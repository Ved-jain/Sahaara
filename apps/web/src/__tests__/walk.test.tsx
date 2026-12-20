import { act, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, expect, test, vi } from 'vitest';
import { WalkingZone } from '../components/WalkingZone';

const originalGps = Object.getOwnPropertyDescriptor(navigator, 'geolocation');
const originalWakeLock = Object.getOwnPropertyDescriptor(navigator, 'wakeLock');
const originalHidden = Object.getOwnPropertyDescriptor(document, 'hidden');

function restore(target: object, key: string, descriptor: PropertyDescriptor | undefined) {
  if (descriptor) Object.defineProperty(target, key, descriptor);
  else Reflect.deleteProperty(target, key);
}

afterEach(() => {
  localStorage.clear();
  restore(navigator, 'geolocation', originalGps);
  restore(navigator, 'wakeLock', originalWakeLock);
  restore(document, 'hidden', originalHidden);
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

test('saves walking park in one tap via GPS and updates radius preset chips', () => {
  const getCurrentPosition = vi.fn((success: PositionCallback) => {
    success({
      coords: { latitude: 28.613912, longitude: 77.209021, accuracy: 15 },
    } as GeolocationPosition);
  });
  Object.defineProperty(window, 'isSecureContext', { configurable: true, value: true });
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { getCurrentPosition, watchPosition: vi.fn() },
  });

  render(<WalkingZone language="en" />);
  expect(screen.getByText('No walking park saved yet')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: '300 m · Large ground' }));
  fireEvent.click(screen.getByRole('button', { name: 'Save where I am as my park' }));

  expect(getCurrentPosition).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Your walking park is ready (300 m circle)')).toBeInTheDocument();

  localStorage.clear();
});

test('simulation ignores GPS jitter and confirms exactly one departure before returning', () => {
  const watchPosition = vi.fn();
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition } });
  render(<WalkingZone language="en" />);
  fireEvent.click(screen.getByRole('button', { name: 'Manual coordinates & practice walk' }));
  fireEvent.click(screen.getByRole('button', { name: 'Start simulated walk' }));
  const next = () => fireEvent.click(screen.getByRole('button', { name: 'Next simulated GPS sample' }));
  expect(screen.getByText('Simulated walk')).toBeInTheDocument();
  next();
  expect(screen.getByText('Inside your zone')).toBeInTheDocument();
  next();
  next();
  expect(screen.getByText('Checking a possible departure')).toBeInTheDocument();
  next();
  expect(screen.getByText('Inside your zone')).toBeInTheDocument();
  next();
  next();
  next();
  expect(screen.getByText('Outside your zone')).toBeInTheDocument();
  expect(screen.getByText(/Departure reminders 1/)).toBeInTheDocument();
  next();
  expect(screen.getByText(/Departure reminders 1/)).toBeInTheDocument();
  next();
  next();
  expect(screen.getByText('Inside your zone')).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Play departure reminder' })).not.toBeInTheDocument();
  expect(watchPosition).not.toHaveBeenCalled();
});

test('live walk saves zone, uses GPS after consent, pauses when hidden, and cleans up wake lock and watch', async () => {
  vi.useFakeTimers();
  vi.stubGlobal('isSecureContext', true);
  let success: PositionCallback | undefined;
  let failure: PositionErrorCallback | null | undefined;
  const watchPosition = vi.fn((onPosition: PositionCallback, onError?: PositionErrorCallback | null) => {
    success = onPosition;
    failure = onError;
    return 42;
  });
  const clearWatch = vi.fn();
  Object.defineProperty(navigator, 'geolocation', { configurable: true, value: { watchPosition, clearWatch } });
  const release = vi.fn(async () => undefined);
  const request = vi.fn(async () => Object.assign(new EventTarget(), { release }));
  Object.defineProperty(navigator, 'wakeLock', { configurable: true, value: { request } });
  const { unmount } = render(<WalkingZone language="en" />);
  expect(watchPosition).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Manual coordinates & practice walk' }));
  fireEvent.change(screen.getByLabelText('Zone latitude'), { target: { value: '28.6' } });
  fireEvent.change(screen.getByLabelText('Zone longitude'), { target: { value: '77.2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save zone' }));
  expect(screen.getByText('Zone saved')).toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Start live walk' })); });
  expect(watchPosition).toHaveBeenCalledTimes(1);
  expect(screen.getByText('Screen wake lock active')).toBeInTheDocument();
  const pos = { coords: { latitude: 28.6, longitude: 77.2, accuracy: 8 }, timestamp: Date.now() };
  act(() => success?.(pos as GeolocationPosition));
  expect(screen.getByText('Inside your zone')).toBeInTheDocument();
  act(() => vi.advanceTimersByTime(31_000));
  expect(screen.getByText('Location updates are stale.')).toBeInTheDocument();
  const oldCallback = success;
  Object.defineProperty(document, 'hidden', { configurable: true, value: true });
  act(() => document.dispatchEvent(new Event('visibilitychange')));
  expect(clearWatch).toHaveBeenCalledWith(42);
  expect(release).toHaveBeenCalledOnce();
  expect(screen.getByText('Location updates paused.')).toBeInTheDocument();
  act(() => oldCallback?.({ ...pos, timestamp: Date.now() } as GeolocationPosition));
  expect(screen.getByText('Location updates paused.')).toBeInTheDocument();
  Object.defineProperty(document, 'hidden', { configurable: true, value: false });
  await act(async () => { document.dispatchEvent(new Event('visibilitychange')); });
  expect(watchPosition).toHaveBeenCalledTimes(2);
  act(() => failure?.({ code: 1 } as GeolocationPositionError));
  expect(screen.getByText('Walk ended')).toBeInTheDocument();
  expect(screen.getByText(/Location permission was denied/)).toBeInTheDocument();
  expect(clearWatch).toHaveBeenCalledTimes(2);
  expect(release).toHaveBeenCalledTimes(2);
  unmount();
});

test('a confirmed simulated exit requests one Hindi device utterance', () => {
  class Utterance {
    constructor(readonly text: string) {}
  }
  const voice = { lang: 'hi-IN', localService: true };
  const speak = vi.fn();
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  vi.stubGlobal('speechSynthesis', { getVoices: () => [voice], speak, cancel: vi.fn() });
  render(<WalkingZone language="hi" />);
  fireEvent.click(screen.getByRole('button', { name: 'अभ्यास सैर और हाथ से निर्देशांक भरें' }));
  fireEvent.click(screen.getByRole('button', { name: 'अभ्यास सैर शुरू करें' }));
  const next = () => fireEvent.click(screen.getByRole('button', { name: 'अगला अभ्यास GPS बिंदु' }));
  for (let index = 0; index < 6; index++) next();
  expect(speak).not.toHaveBeenCalled();
  next();
  expect(speak).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({
    text: 'आप अपने चुने हुए सैर के क्षेत्र से बाहर हैं। कृपया आसपास ध्यान दें।',
    lang: 'hi-IN',
    voice,
  }));
  next();
  expect(speak).toHaveBeenCalledTimes(1);
});

test('ending a live walk logs a safe return and shows weekly walk count', async () => {
  localStorage.clear();
  vi.stubGlobal('isSecureContext', true);
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { watchPosition: vi.fn(() => 1), clearWatch: vi.fn() },
  });
  render(<WalkingZone language="en" />);
  fireEvent.click(screen.getByRole('button', { name: 'Manual coordinates & practice walk' }));
  fireEvent.change(screen.getByLabelText('Zone latitude'), { target: { value: '28.6' } });
  fireEvent.change(screen.getByLabelText('Zone longitude'), { target: { value: '77.2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save zone' }));

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Start live walk' }));
  });
  fireEvent.click(screen.getByRole('button', { name: 'End walk' }));

  expect(screen.getByText(/Walk finished — safe return logged \(1 walk this week\)\./i)).toBeInTheDocument();
  expect(screen.getByText('Walks this week: 1')).toBeInTheDocument();
  localStorage.clear();
});

test('road-in-fog practice simulation alerts after sustained road exposure in fog and suggests safe park', () => {
  const voice = { lang: 'en-IN', localService: true } as SpeechSynthesisVoice;
  class Utterance {
    voice?: SpeechSynthesisVoice;
    lang = '';
    rate = 1;
    onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null;
    onend: (() => void) | null = null;
    constructor(public text: string) {}
  }
  const speak = vi.fn();
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  vi.stubGlobal('speechSynthesis', { getVoices: () => [voice], speak, cancel: vi.fn() });

  render(<WalkingZone language="en" />);
  fireEvent.click(screen.getByRole('button', { name: 'Manual coordinates & practice walk' }));
  fireEvent.click(screen.getByRole('button', { name: 'Practice road-in-fog alert' }));

  expect(screen.getByText(/Safe inner path/i)).toBeInTheDocument();
  const nextStep = () => fireEvent.click(screen.getByRole('button', { name: 'Next road-in-fog step' }));
  nextStep();
  expect(screen.getByText(/Crossing \/ near road/i)).toBeInTheDocument();
  nextStep();
  nextStep();
  expect(screen.getByText(/Too long on road with fog around/i)).toBeInTheDocument();
  expect(screen.getByText(/Lodhi Gardens/i)).toBeInTheDocument();
  expect(speak).toHaveBeenCalledTimes(1);
});

test('bench rest check prompts, supports no-reply nudge, and confirms resting okay', () => {
  const voice = { lang: 'en-IN', localService: true } as SpeechSynthesisVoice;
  class Utterance {
    voice?: SpeechSynthesisVoice;
    lang = '';
    rate = 1;
    onerror: ((event: SpeechSynthesisErrorEvent) => void) | null = null;
    onend: (() => void) | null = null;
    constructor(public text: string) {}
  }
  const speak = vi.fn();
  vi.stubGlobal('SpeechSynthesisUtterance', Utterance);
  vi.stubGlobal('speechSynthesis', { getVoices: () => [voice], speak, cancel: vi.fn() });

  render(<WalkingZone language="en" />);
  fireEvent.click(screen.getByRole('button', { name: 'Manual coordinates & practice walk' }));
  fireEvent.click(screen.getByRole('button', { name: 'Practice bench rest check' }));

  expect(screen.getByText('Still on a bench?')).toBeInTheDocument();
  expect(speak).toHaveBeenCalledTimes(1);

  fireEvent.click(screen.getByRole('button', { name: 'Simulate no reply (2m)' }));
  expect(screen.getByText('Unanswered bench rest check')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'I’m okay, just resting' }));
  expect(screen.getByText(/Resting on bench confirmed/i)).toBeInTheDocument();
});

test('live walk displays road watch, bench watch, and immediate road alert button', async () => {
  localStorage.clear();
  vi.stubGlobal('isSecureContext', true);
  Object.defineProperty(navigator, 'geolocation', {
    configurable: true,
    value: { watchPosition: vi.fn(() => 1), clearWatch: vi.fn() },
  });
  render(<WalkingZone language="en" />);
  fireEvent.click(screen.getByRole('button', { name: 'Manual coordinates & practice walk' }));
  fireEvent.change(screen.getByLabelText('Zone latitude'), { target: { value: '28.6' } });
  fireEvent.change(screen.getByLabelText('Zone longitude'), { target: { value: '77.2' } });
  fireEvent.click(screen.getByRole('button', { name: 'Save zone' }));

  await act(async () => {
    fireEvent.click(screen.getByRole('button', { name: 'Start live walk' }));
  });
  expect(screen.getByText('Road watch')).toBeInTheDocument();
  expect(screen.getByText('Bench rest check')).toBeInTheDocument();

  fireEvent.click(screen.getByRole('button', { name: 'Test road walk alert' }));
  expect(screen.getByText(/Too long on road with fog around/i)).toBeInTheDocument();
});
