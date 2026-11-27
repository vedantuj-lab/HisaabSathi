import assert from 'node:assert/strict';

/**
 * Security Rules Specification Verification Matrix (Dirty Dozen)
 * Verifies the rule invariants defined in security_spec.md against firestore.rules.
 */
import fs from 'node:fs';

const rulesContent = fs.readFileSync(new URL('./firestore.rules', import.meta.url), 'utf8');

// 1. Default deny catch-all at top
assert.match(rulesContent, /match \/\{document=\*\*\}\s*\{\s*allow read, write: if false;/);

// 2. Email verified check enforced
assert.match(rulesContent, /request\.auth\.token\.email_verified == true/);

// 3. No blanket allow list: if isSignedIn()
assert.doesNotMatch(rulesContent, /allow list:\s*if\s*isSignedIn\(\)\s*;/);

// 4. ID poisoning regex guard present
assert.match(rulesContent, /function isValidId\(id\)/);

// 5. Append-only corrections & auditLogs
assert.match(rulesContent, /match \/corrections\/\{correctionId\}[\s\S]*allow update, delete: if false;/);
assert.match(rulesContent, /match \/auditLogs\/\{logId\}[\s\S]*allow update, delete: if false;/);

// 6. Server timestamp enforcement
assert.match(rulesContent, /incoming\(\)\.createdAt == request\.time/);
assert.match(rulesContent, /incoming\(\)\.updatedAt == request\.time/);

// 7. Split PII private subcollection
assert.match(rulesContent, /match \/private\/\{docId\}/);

console.log('All Firestore rules structural security checks passed.');
