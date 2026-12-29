# Zabalí dist pro výměnu obsahu bez instalace a podepíše ho klíčem aplikace: podepsat-obsah.sh <úložiště klíčů> <název klíče>, heslo v KEYSTORE_PASSWORD.
set -euo pipefail; umask 077; T=$(mktemp -d); trap 'rm -rf "$T"' EXIT; export KEYSTORE_PASSWORD
rm -f Ukolix-Obsah.zip; (cd dist && zip -qr -X ../Ukolix-Obsah.zip .)
keytool -importkeystore -noprompt -srckeystore "$1" -srcalias "$2" -srcstorepass:env KEYSTORE_PASSWORD -destkeystore "$T/k.p12" -deststoretype PKCS12 -deststorepass:env KEYSTORE_PASSWORD 2>/dev/null
openssl pkcs12 -in "$T/k.p12" -nocerts -nodes -passin env:KEYSTORE_PASSWORD -out "$T/k.pem" 2>/dev/null
openssl dgst -sha256 -sign "$T/k.pem" -out Ukolix-Obsah.podpis Ukolix-Obsah.zip
openssl pkcs12 -in "$T/k.p12" -clcerts -nokeys -passin env:KEYSTORE_PASSWORD 2>/dev/null | openssl x509 -pubkey -noout > "$T/p.pem"; openssl dgst -sha256 -verify "$T/p.pem" -signature Ukolix-Obsah.podpis Ukolix-Obsah.zip
