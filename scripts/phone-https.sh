#!/usr/bin/env bash
set -euo pipefail
umask 077

host=${1:-}
if ! node -e 'process.exit(require("node:net").isIP(process.argv[1]) === 4 ? 0 : 1)' "$host"; then
  printf '%s\n' 'Usage: bash scripts/phone-https.sh <this-computer-LAN-IPv4>' >&2
  exit 2
fi
repo=$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")/.." && pwd)
certs=$(mktemp -d /tmp/sahaara-phone-https.XXXXXX)
trap 'rm -rf -- "$certs"' EXIT

openssl req -x509 -newkey rsa:3072 -nodes -sha256 -days 2 -subj '/CN=Sahaara temporary phone test CA' \
  -addext 'basicConstraints=critical,CA:TRUE,pathlen:0' -addext 'keyUsage=critical,keyCertSign,cRLSign' \
  -keyout "$certs/ca.key" -out "$certs/ca.pem" 2>"$certs/openssl.log"
openssl req -new -newkey rsa:2048 -nodes -sha256 -subj '/CN=Sahaara LAN test' \
  -keyout "$certs/server.key" -out "$certs/server.csr" 2>>"$certs/openssl.log"
cat > "$certs/leaf.cnf" <<CERT
basicConstraints=critical,CA:FALSE
keyUsage=critical,digitalSignature,keyEncipherment
extendedKeyUsage=serverAuth
subjectAltName=IP:$host
CERT
openssl x509 -req -sha256 -days 1 -in "$certs/server.csr" -CA "$certs/ca.pem" -CAkey "$certs/ca.key" \
  -CAcreateserial -extfile "$certs/leaf.cnf" -out "$certs/server.pem" 2>>"$certs/openssl.log"
openssl x509 -in "$certs/ca.pem" -outform DER -out "$certs/sahaara-test-ca.cer"
openssl verify -CAfile "$certs/ca.pem" -verify_ip "$host" "$certs/server.pem"
rm -f -- "$certs/ca.key" "$certs/server.csr"
printf '\nPhone URL: https://%s:5173\nPublic certificate to transfer: %s/sahaara-test-ca.cer\n' "$host" "$certs"
openssl x509 -in "$certs/ca.pem" -noout -fingerprint -sha256
printf '%s\n\n' 'Leave this terminal running while you test. Remove the test CA from the phone afterward.'
cd "$repo"
SAHAARA_PHONE_HOST="$host" SAHAARA_PHONE_CERT_DIR="$certs" VITE_API_BASE_URL=/v1 npm run dev:web
