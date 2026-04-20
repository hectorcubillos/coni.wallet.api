# Apple Certificates for Wallet Pass Signing

This directory holds the PEM certificates required to sign `.pkpass` files.
These files are **not** committed to source control.

## Required files

| File            | Description                                              |
|-----------------|----------------------------------------------------------|
| `wwdr.pem`      | Apple Worldwide Developer Relations (WWDR) CA certificate |
| `signerCert.pem`| Pass Type ID certificate                                  |
| `signerKey.pem` | Private key for the Pass Type ID certificate              |

## Step-by-step setup

### 1. Create a Pass Type ID (Apple Developer portal)

1. Sign in at https://developer.apple.com/account/
2. Go to **Certificates, IDs & Profiles → Identifiers → Pass Type IDs**
3. Click **+** and register a new Pass Type ID, e.g. `pass.com.mycompany.wallet`

### 2. Generate the Pass Certificate

1. In the Developer portal, select your Pass Type ID → **Create Certificate**
2. Follow the wizard (requires a Certificate Signing Request from Keychain Access on macOS)
3. Download `pass.cer`
4. Double-click to install it in Keychain Access

### 3. Export to PEM

Open Terminal and run:

```bash
# Export the signing certificate
openssl pkcs12 -in ~/Downloads/Certificates.p12 \
  -clcerts -nokeys -out certificates/signerCert.pem

# Export the private key (remove -nodes if you want a passphrase)
openssl pkcs12 -in ~/Downloads/Certificates.p12 \
  -nocerts -nodes -out certificates/signerKey.pem

# If your key has a passphrase, set APPLE_SIGNER_KEY_PASSPHRASE in .env
```

### 4. Download the WWDR certificate

```bash
curl -o certificates/wwdr_der.cer \
  https://www.apple.com/certificateauthority/AppleWWDRCAG4.cer

openssl x509 -in certificates/wwdr_der.cer \
  -inform DER -outform PEM -out certificates/wwdr.pem
```

> **Note:** Apple rotates WWDR certificates. Make sure you use the same generation
> (G1–G6) as your signing certificate. Check the expiry date of your Pass certificate
> in Keychain Access to find the right generation.

### 5. Configure environment variables

Copy `.env.example` to `.env` and fill in:

```
APPLE_TEAM_IDENTIFIER=ABCDE12345
APPLE_PASS_TYPE_IDENTIFIER=pass.com.mycompany.wallet
APPLE_WWDR_CERT_PATH=./certificates/wwdr.pem
APPLE_SIGNER_CERT_PATH=./certificates/signerCert.pem
APPLE_SIGNER_KEY_PATH=./certificates/signerKey.pem
APPLE_SIGNER_KEY_PASSPHRASE=   # leave empty if key is unencrypted
```

## Security

- **Never commit** PEM files or `.p12` files to version control.
- The `.gitignore` already excludes `*.pem` and `*.p12` from this directory.
- In production, load certificate content from a secrets manager (AWS Secrets Manager,
  HashiCorp Vault, etc.) and write to a tmpfs path at startup.
