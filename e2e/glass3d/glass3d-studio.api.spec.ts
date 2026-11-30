import { test, expect } from '@playwright/test';
import { ApiHelper } from '../helpers/api-client';
import { E2E_ENV } from '../config/env';

function parseGlbJson(buf: Buffer): Record<string, unknown> {
  expect(buf.length).toBeGreaterThan(64);
  expect(buf.subarray(0, 4).toString('ascii')).toBe('glTF');
  expect(buf.readUInt32LE(4)).toBe(2);
  expect(buf.readUInt32LE(8)).toBe(buf.length);
  const jsonLen = buf.readUInt32LE(12);
  expect(buf.readUInt32LE(16)).toBe(0x4e4f534a);
  return JSON.parse(buf.subarray(20, 20 + jsonLen).toString('utf8').trim()) as Record<
    string,
    unknown
  >;
}

test.describe('Glass 3D Studio - Full Lifecycle, GLB Export, Tenant Isolation & RBAC (API)', () => {
  test('executes Design -> Configure -> Model Upload -> Version -> Publish -> Approve -> Export -> Clone lifecycle', async ({
    request,
  }) => {
    const api = new ApiHelper(request);
    const admin = await api.login(E2E_ENV.users.compAAdmin);
    const suffix = Date.now().toString().slice(-6);

    // 1. Create Category
    const catRes = await api.post('/api/glass3d/categories', admin.accessToken, {
      code: `CAT3D-${suffix}`,
      name: `Curtain Wall Series ${suffix}`,
      description: 'Architectural facade systems',
    });
    expect(catRes.status()).toBe(201);
    const category = await catRes.json();

    // 2. Create 3D Model metadata
    const modelRes = await api.post('/api/glass3d/models', admin.accessToken, {
      code: `MDL3D-${suffix}`,
      name: `Curved IGU Mullion ${suffix}`,
      categoryId: category.id,
      modelFormat: 'GLB',
      tags: ['igu', 'curved', 'facade'],
    });
    expect(modelRes.status()).toBe(201);
    const model = await modelRes.json();

    // 3. Create Parametric Double-Glazed Curved Configuration with Drill Holes
    const cfgRes = await api.post('/api/glass3d/configurations', admin.accessToken, {
      code: `CFG3D-${suffix}`,
      name: `E2E Double IGU Panel ${suffix}`,
      glassType: 'DOUBLE_GLAZED',
      shape: 'RECTANGULAR',
      widthMm: 1200,
      heightMm: 1800,
      thicknessMm: 24,
      cornerRadiusMm: 40,
      edgeType: 'POLISHED',
      spacerThicknessMm: 12,
      modelId: model.id,
      customProperties: JSON.stringify({
        spacerMaterial: 'WARM_EDGE',
        gasFill: 'ARGON',
        drillHoles: [{ xMm: -400, yMm: 600, diameterMm: 24 }],
      }),
    });
    expect(cfgRes.status()).toBe(201);
    const config = await cfgRes.json();

    // 4. Verify backend parametric GLB 2.0 export produces true multi-mesh geometry (not a prism)
    const glbRes = await api.get(
      `/api/glass3d/export/configuration/${config.id}/glb`,
      admin.accessToken
    );
    expect(glbRes.status()).toBe(200);
    const glbBuf = Buffer.from(await glbRes.body());
    const glbJson = parseGlbJson(glbBuf);
    expect(Array.isArray(glbJson.meshes) ? glbJson.meshes.length : 0).toBe(4);

    // 5. Upload that valid GLB binary into Model Library & verify version history
    const uploadRes = await request.post(
      `${E2E_ENV.apiUrl}/api/glass3d/models/${model.id}/file`,
      {
        headers: api.authHeaders(admin.accessToken),
        multipart: {
          file: {
            name: `panel-${suffix}.glb`,
            mimeType: 'model/gltf-binary',
            buffer: glbBuf,
          },
          changeNotes: 'Initial validated GLB upload from E2E',
        },
      }
    );
    expect(uploadRes.status()).toBe(200);
    const uploadedModel = await uploadRes.json();
    expect(uploadedModel.version).toBeGreaterThanOrEqual(2);

    const versionsRes = await api.get(
      `/api/glass3d/models/${model.id}/versions`,
      admin.accessToken
    );
    expect(versionsRes.status()).toBe(200);
    const versions = await versionsRes.json();
    expect(versions.length).toBeGreaterThanOrEqual(1);

    // 6. Publish Model
    const pubRes = await api.post(
      `/api/glass3d/models/${model.id}/publish`,
      admin.accessToken
    );
    expect(pubRes.status()).toBe(200);
    expect((await pubRes.json()).status).toBe('PUBLISHED');

    // 7. Verify PDF, CSV, JSON exports
    const pdfRes = await api.get(
      `/api/glass3d/export/configuration/${config.id}/report`,
      admin.accessToken
    );
    expect(pdfRes.status()).toBe(200);
    expect(Buffer.from(await pdfRes.body()).subarray(0, 5).toString('ascii')).toBe('%PDF-');

    const csvRes = await api.get(
      `/api/glass3d/export/configuration/${config.id}/csv`,
      admin.accessToken
    );
    expect(csvRes.status()).toBe(200);
    expect(await csvRes.text()).toContain('Preliminary Analytical Estimate');

    // 8. Approve configuration & verify immutability lock + clone to editable draft
    const approveRes = await api.post(
      `/api/glass3d/configurations/${config.id}/approve?notes=E2E+Signoff`,
      admin.accessToken
    );
    expect(approveRes.status()).toBe(200);
    expect((await approveRes.json()).status).toBe('APPROVED');

    const mutateLockedRes = await api.put(
      `/api/glass3d/configurations/${config.id}`,
      admin.accessToken,
      { name: 'Attempted Mutate After Approval' }
    );
    expect(mutateLockedRes.status()).toBe(422);

    const cloneRes = await api.post(
      `/api/glass3d/configurations/${config.id}/clone`,
      admin.accessToken
    );
    expect(cloneRes.status()).toBe(201);
    const cloned = await cloneRes.json();
    expect(cloned.status).toBe('DRAFT');
    expect(cloned.id).not.toBe(config.id);
  });

  test('enforces strict multi-tenant isolation and backend RBAC on all Glass 3D endpoints', async ({
    request,
  }) => {
    const api = new ApiHelper(request);
    const compA = await api.login(E2E_ENV.users.compAAdmin);
    const compB = await api.login(E2E_ENV.users.compBAdmin);
    const viewer = await api.login(E2E_ENV.users.viewer);
    const suffix = Date.now().toString().slice(-6);

    // Tenant A creates a private configuration
    const createRes = await api.post('/api/glass3d/configurations', compA.accessToken, {
      code: `ISO-${suffix}`,
      name: `Tenant A Secret Glass ${suffix}`,
      glassType: 'TEMPERED',
      shape: 'RECTANGULAR',
      widthMm: 1000,
      heightMm: 1500,
      thicknessMm: 10,
    });
    expect(createRes.status()).toBe(201);
    const tenantAConfig = await createRes.json();

    // Tenant B cannot read, update, delete, or export Tenant A's configuration
    expect(
      (await api.get(`/api/glass3d/configurations/${tenantAConfig.id}`, compB.accessToken)).status()
    ).toBe(404);
    expect(
      (
        await api.put(`/api/glass3d/configurations/${tenantAConfig.id}`, compB.accessToken, {
          name: 'Cross-Tenant Hijack',
        })
      ).status()
    ).toBe(404);
    expect(
      (
        await api.delete(`/api/glass3d/configurations/${tenantAConfig.id}`, compB.accessToken)
      ).status()
    ).toBe(404);
    expect(
      (
        await api.get(
          `/api/glass3d/export/configuration/${tenantAConfig.id}/glb`,
          compB.accessToken
        )
      ).status()
    ).toBe(404);

    // Unauthorized VIEWER role is blocked with 403 on Glass 3D read, create, and export endpoints
    expect((await api.get('/api/glass3d/configurations', viewer.accessToken)).status()).toBe(403);
    expect((await api.get('/api/glass3d/models', viewer.accessToken)).status()).toBe(403);
    expect(
      (
        await api.post('/api/glass3d/configurations', viewer.accessToken, {
          code: `UNAUTH-${suffix}`,
          name: 'Unauthorized',
          glassType: 'TEMPERED',
          widthMm: 1000,
          heightMm: 1000,
          thicknessMm: 8,
        })
      ).status()
    ).toBe(403);
    expect(
      (
        await api.get(
          `/api/glass3d/export/configuration/${tenantAConfig.id}/glb`,
          viewer.accessToken
        )
      ).status()
    ).toBe(403);
  });
});
