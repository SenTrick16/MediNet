import { NoblePQCProvider } from '@hms/crypto';
const p = new NoblePQCProvider();
const keys = p.generateSignatureKeyPair();
console.log('pub', keys.publicKey?.length, 'priv', keys.privateKey?.length);
