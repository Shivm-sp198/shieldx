# ShieldX Blockchain + SHA256 + IndexedDB TODO

## Plan Progress
- [x] Understand files ✓
- [x] Confirm plan with user ✓

## Implementation Steps
1. [x] **Add SHA256, IndexedDB, Blockchain classes** to script.js ✓

2. [x] **Update script.js functions** – login/vault hash+DB+blockchain ✓

3. **Update HTML**: Add chain viewer UI ✓

4. **Update CSS**: Viewer styles ✓

   - doLogin(): hash creds → DB logins + blockchain block
   - saveVI(): hash item → DB vault + blockchain block
   - Add renderChainViewer(), toggleChainViewer()

3. **Update HTML**: Add chain viewer UI in #vaultOpen

4. **Update CSS**: Chain block styles

5. **Test**
   - Login → DevTools confirm DB insert + block 1
   - Add vault item → block 2, viewer shows chain
   - Validate chain integrity

6. **Complete** → attempt_completion

**Current Step: 1/6**
