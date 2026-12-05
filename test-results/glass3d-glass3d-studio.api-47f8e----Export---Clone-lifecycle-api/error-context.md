# Instructions

- Following Playwright test failed.
- Explain why, be concise, respect Playwright best practices.
- Provide a snippet of code with the fix, if possible.

# Test info

- Name: glass3d\glass3d-studio.api.spec.ts >> Glass 3D Studio - Full Lifecycle, GLB Export, Tenant Isolation & RBAC (API) >> executes Design -> Configure -> Model Upload -> Version -> Publish -> Approve -> Export -> Clone lifecycle
- Location: e2e\glass3d\glass3d-studio.api.spec.ts:19:3

# Error details

```
Error: expect(received).toBe(expected) // Object.is equality

Expected: 201
Received: 200
```

# Test source

```ts
  1   | import { test, expect } from '@playwright/test';
  2   | import { ApiHelper } from '../helpers/api-client';
  3   | import { E2E_ENV } from '../config/env';
  4   | 
  5   | function parseGlbJson(buf: Buffer): Record<string, unknown> {
  6   |   expect(buf.length).toBeGreaterThan(64);
  7   |   expect(buf.subarray(0, 4).toString('ascii')).toBe('glTF');
  8   |   expect(buf.readUInt32LE(4)).toBe(2);
  9   |   expect(buf.readUInt32LE(8)).toBe(buf.length);
  10  |   const jsonLen = buf.readUInt32LE(12);
  11  |   expect(buf.readUInt32LE(16)).toBe(0x4e4f534a);
  12  |   return JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8').trim()) as Record<
  13  |     string,
  14  |     unknown
  15  |   >;
  16  | }
  17  | 
  18  | test.describe('Glass 3D Studio - Full Lifecycle, GLB Export, Tenant Isolation & RBAC (API)', () => {
  19  |   test('executes Design -> Configure -> Model Upload -> Version -> Publish -> Approve -> Export -> Clone lifecycle', async ({
  20  |     request,
  21  |   }) => {
  22  |     const api = new ApiHelper(request);
  23  |     const admin = await api.login(E2E_ENV.users.compAAdmin);
  24  |     const suffix = Date.now().toString().slice(-6);
  25  | 
  26  |     // 1. Create Category
  27  |     const catRes = await api.post('/api/glass3d/categories', admin.accessToken, {
  28  |       code: `CAT3D-${suffix}`,
  29  |       name: `Curtain Wall Series ${suffix}`,
  30  |       description: 'Architectural facade systems',
  31  |     });
> 32  |     expect(catRes.status()).toBe(201);
      |                             ^ Error: expect(received).toBe(expected) // Object.is equality
  33  |     const category = await catRes.json();
  34  | 
  35  |     // 2. Create 3D Model metadata
  36  |     const modelRes = await api.post('/api/glass3d/models', admin.accessToken, {
  37  |       code: `MDL3D-${suffix}`,
  38  |       name: `Curved IGU Mullion ${suffix}`,
  39  |       categoryId: category.id,
  40  |       modelFormat: 'GLB',
  41  |       tags: ['igu', 'curved', 'facade'],
  42  |     });
  43  |     expect(modelRes.status()).toBe(201);
  44  |     const model = await modelRes.json();
  45  | 
  46  |     // 3. Create Parametric Double-Glazed Curved Configuration with Drill Holes
  47  |     const cfgRes = await api.post('/api/glass3d/configurations', admin.accessToken, {
  48  |       code: `CFG3D-${suffix}`,
  49  |       name: `E2E Double IGU Panel ${suffix}`,
  50  |       glassType: 'DOUBLE_GLAZED',
  51  |       shape: 'RECTANGULAR',
  52  |       widthMm: 1200,
  53  |       heightMm: 1800,
  54  |       thicknessMm: 24,
  55  |       cornerRadiusMm: 40,
  56  |       edgeType: 'POLISHED',
  57  |       spacerThicknessMm: 12,
  58  |       modelId: model.id,
  59  |       customProperties: JSON.stringify({
  60  |         spacerMaterial: 'WARM_EDGE',
  61  |         gasFill: 'ARGON',
  62  |         drillHoles: [{ xMm: -400, yMm: 600, diameterMm: 24 }],
  63  |       }),
  64  |     });
  65  |     expect(cfgRes.status()).toBe(201);
  66  |     const config = await cfgRes.json();
  67  | 
  68  |     // 4. Verify backend parametric GLB 2.0 export produces true multi-mesh geometry (not a prism)
  69  |     const glbRes = await api.get(
  70  |       `/api/glass3d/export/configuration/${config.id}/glb`,
  71  |       admin.accessToken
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
```