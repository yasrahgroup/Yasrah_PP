# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: glass3d\glass3d-studio.api.spec.ts >> Glass 3D Studio - Full Lifecycle, GLB Export, Tenant Isolation & RBAC (API) >> enforces strict multi-tenant isolation and backend RBAC on all Glass 3D endpoints
- Location: e2e\glass3d\glass3d-studio.api.spec.ts:153:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 201
Received: 200
```

# Test source

```ts
  72  |     );
  73  |     expect(glbRes.status()).toBe(200);
  74  |     const glbBuf = Buffer.from(await glbRes.body());
  75  |     const glbJson = parseGlbJson(glbBuf);
  76  |     expect(Array.isArray(glbJson.meshes) ? glbJson.meshes.length : 0).toBe(4);
  77  | 
  78  |     // 5. Upload that valid GLB binary into Model Library & verify version history
  79  |     const uploadRes = await request.post(
  80  |       `${E2E_ENV.apiUrl}/api/glass3d/models/${model.id}/file`,
  81  |       {
  82  |         headers: api.authHeaders(admin.accessToken),
  83  |         multipart: {
  84  |           file: {
  85  |             name: `panel-${suffix}.glb`,
  86  |             mimeType: 'model/gltf-binary',
  87  |             buffer: glbBuf,
  88  |           },
  89  |           changeNotes: 'Initial validated GLB upload from E2E',
  90  |         },
  91  |       }
  92  |     );
  93  |     expect(uploadRes.status()).toBe(200);
  94  |     const uploadedModel = await uploadRes.json();
  95  |     expect(uploadedModel.version).toBeGreaterThanOrEqual(2);
  96  | 
  97  |     const versionsRes = await api.get(
  98  |       `/api/glass3d/models/${model.id}/versions`,
  99  |       admin.accessToken
  100 |     );
  101 |     expect(versionsRes.status()).toBe(200);
  102 |     const versions = await versionsRes.json();
  103 |     expect(versions.length).toBeGreaterThanOrEqual(1);
  104 | 
  105 |     // 6. Publish Model
  106 |     const pubRes = await api.post(
  107 |       `/api/glass3d/models/${model.id}/publish`,
  108 |       admin.accessToken
  109 |     );
  110 |     expect(pubRes.status()).toBe(200);
  111 |     expect((await pubRes.json()).status).toBe('PUBLISHED');
  112 | 
  113 |     // 7. Verify PDF, CSV, JSON exports
  114 |     const pdfRes = await api.get(
  115 |       `/api/glass3d/export/configuration/${config.id}/report`,
  116 |       admin.accessToken
  117 |     );
  118 |     expect(pdfRes.status()).toBe(200);
  119 |     expect(Buffer.from(await pdfRes.body()).subarray(0, 5).toString('ascii')).toBe('%PDF-');
  120 | 
  121 |     const csvRes = await api.get(
  122 |       `/api/glass3d/export/configuration/${config.id}/csv`,
  123 |       admin.accessToken
  124 |     );
  125 |     expect(csvRes.status()).toBe(200);
  126 |     expect(await csvRes.text()).toContain('Preliminary Analytical Estimate');
  127 | 
  128 |     // 8. Approve configuration & verify immutability lock + clone to editable draft
  129 |     const approveRes = await api.post(
  130 |       `/api/glass3d/configurations/${config.id}/approve?notes=E2E+Signoff`,
  131 |       admin.accessToken
  132 |     );
  133 |     expect(approveRes.status()).toBe(200);
  134 |     expect((await approveRes.json()).status).toBe('APPROVED');
  135 | 
  136 |     const mutateLockedRes = await api.put(
  137 |       `/api/glass3d/configurations/${config.id}`,
  138 |       admin.accessToken,
  139 |       { name: 'Attempted Mutate After Approval' }
  140 |     );
  141 |     expect(mutateLockedRes.status()).toBe(422);
  142 | 
  143 |     const cloneRes = await api.post(
  144 |       `/api/glass3d/configurations/${config.id}/clone`,
  145 |       admin.accessToken
  146 |     );
  147 |     expect(cloneRes.status()).toBe(201);
  148 |     const cloned = await cloneRes.json();
  149 |     expect(cloned.status).toBe('DRAFT');
  150 |     expect(cloned.id).not.toBe(config.id);
  151 |   });
  152 | 
  153 |   test('enforces strict multi-tenant isolation and backend RBAC on all Glass 3D endpoints', async ({
  154 |     request,
  155 |   }) => {
  156 |     const api = new ApiHelper(request);
  157 |     const compA = await api.login(E2E_ENV.users.compAAdmin);
  158 |     const compB = await api.login(E2E_ENV.users.compBAdmin);
  159 |     const viewer = await api.login(E2E_ENV.users.viewer);
  160 |     const suffix = Date.now().toString().slice(-6);
  161 | 
  162 |     // Tenant A creates a private configuration
  163 |     const createRes = await api.post('/api/glass3d/configurations', compA.accessToken, {
  164 |       code: `ISO-${suffix}`,
  165 |       name: `Tenant A Secret Glass ${suffix}`,
  166 |       glassType: 'TEMPERED',
  167 |       shape: 'RECTANGULAR',
  168 |       widthMm: 1000,
  169 |       heightMm: 1500,
  170 |       thicknessMm: 10,
  171 |     });
> 172 |     expect(createRes.status()).toBe(201);
      |                                ^ Error: expect(received).toBe(expected) // Object.is equality
  173 |     const tenantAConfig = await createRes.json();
  174 | 
  175 |     // Tenant B cannot read, update, delete, or export Tenant A's configuration
  176 |     expect(
  177 |       (await api.get(`/api/glass3d/configurations/${tenantAConfig.id}`, compB.accessToken)).status()
  178 |     ).toBe(404);
  179 |     expect(
  180 |       (
  181 |         await api.put(`/api/glass3d/configurations/${tenantAConfig.id}`, compB.accessToken, {
  182 |           name: 'Cross-Tenant Hijack',
  183 |         })
  184 |       ).status()
  185 |     ).toBe(404);
  186 |     expect(
  187 |       (
  188 |         await api.delete(`/api/glass3d/configurations/${tenantAConfig.id}`, compB.accessToken)
  189 |       ).status()
  190 |     ).toBe(404);
  191 |     expect(
  192 |       (
  193 |         await api.get(
  194 |           `/api/glass3d/export/configuration/${tenantAConfig.id}/glb`,
  195 |           compB.accessToken
  196 |         )
  197 |       ).status()
  198 |     ).toBe(404);
  199 | 
  200 |     // Unauthorized VIEWER role is blocked with 403 on Glass 3D read, create, and export endpoints
  201 |     expect((await api.get('/api/glass3d/configurations', viewer.accessToken)).status()).toBe(403);
  202 |     expect((await api.get('/api/glass3d/models', viewer.accessToken)).status()).toBe(403);
  203 |     expect(
  204 |       (
  205 |         await api.post('/api/glass3d/configurations', viewer.accessToken, {
  206 |           code: `UNAUTH-${suffix}`,
  207 |           name: 'Unauthorized',
  208 |           glassType: 'TEMPERED',
  209 |           widthMm: 1000,
  210 |           heightMm: 1000,
  211 |           thicknessMm: 8,
  212 |         })
  213 |       ).status()
  214 |     ).toBe(403);
  215 |     expect(
  216 |       (
  217 |         await api.get(
  218 |           `/api/glass3d/export/configuration/${tenantAConfig.id}/glb`,
  219 |           viewer.accessToken
  220 |         )
  221 |       ).status()
  222 |     ).toBe(403);
  223 |   });
  224 | });
  225 | 
```