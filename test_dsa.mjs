import { ml_dsa65 } from '@noble/post-quantum/ml-dsa.js';
const keys = ml_dsa65.keygen();
const msg = new Uint8Array([1, 2, 3]);
const sig = ml_dsa65.sign(msg, keys.secretKey);

try {
  console.log("verify(publicKey, msg, sig) =", ml_dsa65.verify(keys.publicKey, msg, sig));
} catch (e) {
  console.log("verify(publicKey, msg, sig) failed:", e.message);
}

try {
  console.log("verify(sig, msg, publicKey) =", ml_dsa65.verify(sig, msg, keys.publicKey));
} catch (e) {
  console.log("verify(sig, msg, publicKey) failed:", e.message);
}
