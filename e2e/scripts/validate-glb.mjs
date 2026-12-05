import fs from 'node:fs';
import path from 'node:path';
import process from 'node:process';
import validator from 'gltf-validator';

const fixtureDir = path.resolve(process.cwd(), 'backend/java/target/glb-validation');
const files = fs.existsSync(fixtureDir)
  ? fs.readdirSync(fixtureDir).filter((file) => file.endsWith('.glb')).sort()
  : [];

if (files.length === 0) {
  throw new Error(`No generated backend GLB fixtures found in ${fixtureDir}. Run the backend GLB fixture test first.`);
}

function readJsonAndBinary(bytes, name) {
  if (bytes.length < 28 || bytes.toString('ascii', 0, 4) !== 'glTF') {
    throw new Error(`${name}: invalid GLB header`);
  }
  if (bytes.readUInt32LE(4) !== 2 || bytes.readUInt32LE(8) !== bytes.length) {
    throw new Error(`${name}: unsupported GLB version or declared file length mismatch`);
  }
  const jsonLength = bytes.readUInt32LE(12);
  if (bytes.readUInt32LE(16) !== 0x4e4f534a) throw new Error(`${name}: missing JSON chunk`);
  const jsonStart = 20;
  const jsonEnd = jsonStart + jsonLength;
  const json = JSON.parse(bytes.subarray(jsonStart, jsonEnd).toString('utf8').trim());
  if (bytes.readUInt32LE(jsonEnd + 4) !== 0x004e4942) throw new Error(`${name}: missing BIN chunk`);
  return { json, binStart: jsonEnd + 8 };
}

function accessorReader(json, binStart, accessorIndex, name) {
  const accessor = json.accessors[accessorIndex];
  if (!accessor) throw new Error(`${name}: primitive references missing accessor ${accessorIndex}`);
  const view = json.bufferViews[accessor.bufferView];
  if (!view || view.buffer !== 0) throw new Error(`${name}: invalid buffer view`);
  const start = binStart + (view.byteOffset || 0) + (accessor.byteOffset || 0);
  return { accessor, start, stride: view.byteStride || (accessor.componentType === 5126 ? 4 : accessor.componentType === 5123 ? 2 : 4) };
}

function readIndex(bytes, reader, i) {
  if (reader.accessor.componentType === 5123) return bytes.readUInt16LE(reader.start + i * reader.stride);
  if (reader.accessor.componentType === 5125) return bytes.readUInt32LE(reader.start + i * reader.stride);
  throw new Error('Indices must use UNSIGNED_SHORT or UNSIGNED_INT');
}

function pointInTriangle(px, py, a, b, c) {
  const cross = (p, q, x, y) => (x - q[0]) * (p[1] - q[1]) - (p[0] - q[0]) * (y - q[1]);
  const d1 = cross(a, b, px, py);
  const d2 = cross(b, c, px, py);
  const d3 = cross(c, a, px, py);
  const hasNegative = d1 < -1e-9 || d2 < -1e-9 || d3 < -1e-9;
  const hasPositive = d1 > 1e-9 || d2 > 1e-9 || d3 > 1e-9;
  return !(hasNegative && hasPositive);
}

function validateMeshData(bytes, json, binStart, filename) {
  const meshes = json.meshes || [];
  if (!meshes.length) throw new Error(`${filename}: no meshes found`);
  for (const mesh of meshes) {
    for (const primitive of mesh.primitives || []) {
      const position = accessorReader(json, binStart, primitive.attributes?.POSITION, filename);
      const normal = accessorReader(json, binStart, primitive.attributes?.NORMAL, filename);
      const indices = accessorReader(json, binStart, primitive.indices, filename);
      const count = position.accessor.count;
      if (position.accessor.type !== 'VEC3' || normal.accessor.type !== 'VEC3' || normal.accessor.count !== count) {
        throw new Error(`${filename}/${mesh.name}: POSITION and NORMAL accessor shapes do not match`);
      }
      const vertices = [];
      const normals = [];
      for (let i = 0; i < count; i++) {
        const p = [0, 1, 2].map((axis) => bytes.readFloatLE(position.start + i * position.stride * 3 + axis * 4));
        const n = [0, 1, 2].map((axis) => bytes.readFloatLE(normal.start + i * normal.stride * 3 + axis * 4));
        if (![...p, ...n].every(Number.isFinite)) throw new Error(`${filename}/${mesh.name}: non-finite vertex or normal`);
        const normalLength = Math.hypot(...n);
        if (Math.abs(normalLength - 1) > 0.02) throw new Error(`${filename}/${mesh.name}: non-unit vertex normal (${normalLength})`);
        vertices.push(p);
        normals.push(n);
      }
      const indexCount = indices.accessor.count;
      if (indexCount < 3 || indexCount % 3 !== 0) throw new Error(`${filename}/${mesh.name}: index count is not a triangle list`);
      for (let i = 0; i < indexCount; i += 3) {
        const ia = readIndex(bytes, indices, i);
        const ib = readIndex(bytes, indices, i + 1);
        const ic = readIndex(bytes, indices, i + 2);
        if (ia >= count || ib >= count || ic >= count) throw new Error(`${filename}/${mesh.name}: index exceeds vertex count`);
        const a = vertices[ia], b = vertices[ib], c = vertices[ic];
        const ab = b.map((v, axis) => v - a[axis]);
        const ac = c.map((v, axis) => v - a[axis]);
        const geometricNormal = [
          ab[1] * ac[2] - ab[2] * ac[1],
          ab[2] * ac[0] - ab[0] * ac[2],
          ab[0] * ac[1] - ab[1] * ac[0],
        ];
        const area2 = Math.hypot(...geometricNormal);
        if (area2 < 1e-12) throw new Error(`${filename}/${mesh.name}: degenerate triangle`);
        const averageNormal = normals[ia].map((v, axis) => v + normals[ib][axis] + normals[ic][axis]);
        const facing = geometricNormal.reduce((sum, v, axis) => sum + v * averageNormal[axis], 0);
        if (facing <= 0) throw new Error(`${filename}/${mesh.name}: triangle winding opposes vertex normals`);
      }
    }
  }
}

function hasFrontFaceAt(json, binStart, bytes, filename, point) {
  for (const mesh of json.meshes || []) {
    for (const primitive of mesh.primitives || []) {
      const position = accessorReader(json, binStart, primitive.attributes.POSITION, filename);
      const normal = accessorReader(json, binStart, primitive.attributes.NORMAL, filename);
      const indices = accessorReader(json, binStart, primitive.indices, filename);
      const getPos = (index) => [0, 1, 2].map((axis) => bytes.readFloatLE(position.start + index * 12 + axis * 4));
      const getNormal = (index) => [0, 1, 2].map((axis) => bytes.readFloatLE(normal.start + index * 12 + axis * 4));
      for (let i = 0; i < indices.accessor.count; i += 3) {
        const ids = [0, 1, 2].map((j) => readIndex(bytes, indices, i + j));
        if (!ids.every((id) => getNormal(id)[2] > 0.99)) continue;
        const a = getPos(ids[0]), b = getPos(ids[1]), c = getPos(ids[2]);
        if (pointInTriangle(point[0], point[1], a, b, c)) return true;
      }
    }
  }
  return false;
}

let failed = false;
for (const file of files) {
  const fullPath = path.join(fixtureDir, file);
  const bytes = fs.readFileSync(fullPath);
  const { json, binStart } = readJsonAndBinary(bytes, file);
  const report = await validator.validateBytes(new Uint8Array(bytes), { uri: file });
  validateMeshData(bytes, json, binStart, file);
  if (report.issues.numErrors > 0) {
    failed = true;
    console.error(`FAIL ${file}: Khronos validator reported ${report.issues.numErrors} error(s)`);
    for (const message of report.issues.messages.filter((issue) => issue.severity === 0)) console.error(`  ${message.code}: ${message.message}`);
  } else {
    console.log(`PASS ${file}: ${json.meshes.length} meshes, ${report.issues.numWarnings} Khronos warning(s), valid indices/normals/winding`);
  }
  if (file === 'drilled.glb' && hasFrontFaceAt(json, binStart, bytes, file, [0, -0.5])) {
    failed = true;
    console.error('FAIL drilled.glb: a front-face triangle covers the requested through-hole center');
  }
  if (file === 'custom-cutout.glb' && hasFrontFaceAt(json, binStart, bytes, file, [0.44, 0.88])) {
    failed = true;
    console.error('FAIL custom-cutout.glb: a front-face triangle covers the NOTCHED_SHOWER cutout');
  }
  if (file === 'double-igu.glb') {
    const names = json.meshes.map((mesh) => mesh.name || '');
    if (!names.some((name) => name.includes('Spacer')) || !names.some((name) => name.includes('Cavity'))) {
      failed = true;
      console.error('FAIL double-igu.glb: spacer frame or gas cavity mesh is missing');
    }
  }
  if (file === 'curved.glb') {
    const positionAccessor = json.accessors[json.meshes[0].primitives[0].attributes.POSITION];
    const depth = positionAccessor.max[2] - positionAccessor.min[2];
    if (depth <= 0.05) {
      failed = true;
      console.error(`FAIL curved.glb: curved mesh depth ${depth} is too small`);
    }
  }
}

if (failed) process.exitCode = 1;
