import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { Camera, Download, Layers } from 'lucide-react';
import { glass3dApi } from '../api';
import { StructuralViewer, type StructuralViewerHandle } from '../components/StructuralViewer';
import { buildDefaultLayersForConfig } from '../engine/glassGeometry';
import { calculateOpticalThermalMetrics, formatDimension } from '../engine/glassOptics';
import { generateTemplatedDownload, TemplateUnavailableError } from '../../../shared/templates';
import { useAppToast } from '../../../App';
import type {
  CustomShapePreset,
  EdgeType,
  GasFillType,
  Glass3dConfiguration,
  Glass3dCustomProperties,
  Glass3dLayer,
  GlassDrillHole,
  GlassShape,
  GlassType,
  InterlayerType,
  MeasurementUnit,
  SpacerMaterial,
  ViewerMode,
} from '../types';

type AssemblyPreset = 'LAMINATED' | 'DOUBLE_GLAZED' | 'TRIPLE_GLAZED' | 'LAMINATED_IGU';

export const StructuralVisualizer: React.FC = () => {
  const [searchParams] = useSearchParams();
  const viewerRef = useRef<StructuralViewerHandle>(null);
  const toast = useAppToast();

  const [loadedConfigId, setLoadedConfigId] = useState<string>('');
  const [loadedConfigLayers, setLoadedConfigLayers] = useState<Glass3dLayer[] | null>(null);
  const [shape, setShape] = useState<GlassShape>('RECTANGULAR');
  const [glassType, setGlassType] = useState<GlassType>('DOUBLE_GLAZED');
  const [cornerRadiusMm, setCornerRadiusMm] = useState(0);
  const [customShapePreset, setCustomShapePreset] = useState<CustomShapePreset | undefined>(
    undefined
  );
  const [bendRadiusMm, setBendRadiusMm] = useState<number | undefined>(undefined);
  const [arcAngleDeg, setArcAngleDeg] = useState<number | undefined>(undefined);
  const [edgeType, setEdgeType] = useState<EdgeType>('POLISHED');
  const [drillHoles, setDrillHoles] = useState<GlassDrillHole[]>([]);

  const [assembly, setAssembly] = useState<AssemblyPreset>('DOUBLE_GLAZED');
  const [viewMode, setViewMode] = useState<ViewerMode>('exploded');
  const [explosionFactor, setExplosionFactor] = useState(1.0);
  const [unit, setUnit] = useState<MeasurementUnit>('mm');
  const [selectedLayerSeq, setSelectedLayerSeq] = useState<number | null>(null);

  // Configurable layer stack parameters
  const [widthMm, setWidthMm] = useState(1000);
  const [heightMm, setHeightMm] = useState(1400);
  const [outerPaneMm, setOuterPaneMm] = useState(6);
  const [innerPaneMm, setInnerPaneMm] = useState(6);
  const [centerPaneMm, setCenterPaneMm] = useState(4);
  const [includeLowE, setIncludeLowE] = useState(true);
  const [tintOuter, setTintOuter] = useState(false);
  const [interlayerType, setInterlayerType] = useState<InterlayerType>('PVB');
  const [interlayerMm, setInterlayerMm] = useState(1.52);
  const [spacerMm, setSpacerMm] = useState(12);
  const [spacerMaterial, setSpacerMaterial] = useState<SpacerMaterial>('WARM_EDGE');
  const [gasFill, setGasFill] = useState<GasFillType>('ARGON');

  const { data: savedConfigs = [] } = useQuery({
    queryKey: ['glass3d-configurations'],
    queryFn: () => glass3dApi.getConfigurations(),
    retry: false,
  });

  const applySavedConfiguration = (cfg: Glass3dConfiguration) => {
    setLoadedConfigId(cfg.id);
    setSelectedLayerSeq(null);
    setWidthMm(Number(cfg.widthMm) || 1000);
    setHeightMm(Number(cfg.heightMm) || 1400);
    setShape(cfg.shape || 'RECTANGULAR');
    setGlassType((cfg.glassType as GlassType) || 'DOUBLE_GLAZED');
    setCornerRadiusMm(Number(cfg.cornerRadiusMm || 0));
    setEdgeType((cfg.edgeType as EdgeType) || 'POLISHED');

    let parsed: Glass3dCustomProperties = {};
    if (cfg.customProperties) {
      try {
        parsed = JSON.parse(cfg.customProperties) as Glass3dCustomProperties;
      } catch {
        parsed = {};
      }
    }
    setCustomShapePreset(parsed.customShapePreset);
    setBendRadiusMm(parsed.bendRadiusMm);
    setArcAngleDeg(parsed.arcAngleDeg);
    setDrillHoles(Array.isArray(parsed.drillHoles) ? parsed.drillHoles : []);
    if (parsed.spacerMaterial) setSpacerMaterial(parsed.spacerMaterial);
    if (parsed.gasFill) setGasFill(parsed.gasFill);
    if (parsed.interlayerThicknessMm) setInterlayerMm(parsed.interlayerThicknessMm);
    if (cfg.spacerThicknessMm) setSpacerMm(Number(cfg.spacerThicknessMm));

    if (cfg.layers && cfg.layers.length > 0) {
      const normalized: Glass3dLayer[] = cfg.layers.map((l) => {
        let props: Record<string, unknown> = {};
        if (l.properties) {
          try {
            props = JSON.parse(l.properties) as Record<string, unknown>;
          } catch {
            props = {};
          }
        }
        return {
          ...l,
          thicknessMm: Number(l.thicknessMm),
          label: (props.label as string) || l.label || l.layerType,
          spacerMaterial: (props.spacerMaterial as SpacerMaterial) || parsed.spacerMaterial,
          gasFill: (props.gasFill as GasFillType) || parsed.gasFill,
          interlayerType: (props.interlayerType as InterlayerType) || (cfg.interlayerType as InterlayerType),
        };
      });
      setLoadedConfigLayers(normalized);
    } else {
      setLoadedConfigLayers(
        buildDefaultLayersForConfig({
          widthMm: Number(cfg.widthMm) || 1000,
          heightMm: Number(cfg.heightMm) || 1400,
          thicknessMm: Number(cfg.thicknessMm) || 10,
          glassType: (cfg.glassType as GlassType) || 'DOUBLE_GLAZED',
          shape: cfg.shape || 'RECTANGULAR',
          spacerThicknessMm: Number(cfg.spacerThicknessMm || 12),
          spacerMaterial: parsed.spacerMaterial,
          gasFill: parsed.gasFill,
          interlayerType: cfg.interlayerType as InterlayerType,
          interlayerThicknessMm: parsed.interlayerThicknessMm,
        })
      );
    }
  };

  useEffect(() => {
    const queryConfigId = searchParams.get('configId');
    if (queryConfigId && queryConfigId !== loadedConfigId) {
      const match = savedConfigs.find((c) => c.id === queryConfigId);
      if (match) {
        applySavedConfiguration(match);
      } else {
        glass3dApi
          .getConfiguration(queryConfigId)
          .then((cfg) => applySavedConfiguration(cfg))
          .catch(() => {
            // Keep default assembly if inaccessible
          });
      }
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams, savedConfigs]);

  const presetLayers: Glass3dLayer[] = useMemo(() => {
    const outerColor = tintOuter ? '#6d8d9e' : '#cce7f2';
    const outerGlassType = tintOuter ? 'TINTED' : includeLowE ? 'LOW_E' : 'TEMPERED';

    if (assembly === 'LAMINATED') {
      return [
        {
          layerSequence: 1,
          layerType: 'GLASS',
          glassType: outerGlassType,
          thicknessMm: outerPaneMm,
          colorHex: outerColor,
          transparency: tintOuter ? 0.56 : 0.88,
          label: `Outer ${outerGlassType.replace(/_/g, ' ')} Lite`,
        },
        {
          layerSequence: 2,
          layerType: 'INTERLAYER',
          interlayerType,
          thicknessMm: interlayerMm,
          colorHex: '#e6eff7',
          transparency: 0.6,
          label: `${interlayerType} Interlayer`,
        },
        {
          layerSequence: 3,
          layerType: 'GLASS',
          glassType: 'TEMPERED',
          thicknessMm: innerPaneMm,
          colorHex: '#d8edf5',
          transparency: 0.88,
          label: 'Inner Tempered Lite',
        },
      ];
    }

    if (assembly === 'DOUBLE_GLAZED') {
      const list: Glass3dLayer[] = [
        {
          layerSequence: 1,
          layerType: 'GLASS',
          glassType: outerGlassType,
          thicknessMm: outerPaneMm,
          colorHex: outerColor,
          transparency: tintOuter ? 0.56 : 0.86,
          label: `Outer ${outerGlassType.replace(/_/g, ' ')} Lite`,
        },
      ];
      if (includeLowE) {
        list.push({
          layerSequence: 2,
          layerType: 'COATING',
          thicknessMm: 0.4,
          colorHex: '#38bdf8',
          transparency: 0.4,
          label: 'Low-E Surface #2 Coating',
        });
      }
      list.push(
        {
          layerSequence: list.length + 1,
          layerType: 'AIR_GAP',
          thicknessMm: spacerMm,
          spacerMaterial,
          gasFill,
          colorHex: '#aedcf2',
          transparency: 0.1,
          label: `${gasFill} Cavity + ${spacerMaterial.replace(/_/g, ' ')} Spacer`,
        },
        {
          layerSequence: list.length + 2,
          layerType: 'GLASS',
          glassType: 'CLEAR_FLOAT',
          thicknessMm: innerPaneMm,
          colorHex: '#d8edf5',
          transparency: 0.89,
          label: 'Inner Clear Float Lite',
        }
      );
      return list;
    }

    if (assembly === 'TRIPLE_GLAZED') {
      return [
        {
          layerSequence: 1,
          layerType: 'GLASS',
          glassType: outerGlassType,
          thicknessMm: outerPaneMm,
          colorHex: outerColor,
          transparency: tintOuter ? 0.56 : 0.85,
          label: `Outer ${outerGlassType.replace(/_/g, ' ')} Lite`,
        },
        {
          layerSequence: 2,
          layerType: 'AIR_GAP',
          thicknessMm: spacerMm,
          spacerMaterial,
          gasFill,
          colorHex: '#aedcf2',
          transparency: 0.1,
          label: `Outer ${gasFill} Cavity`,
        },
        {
          layerSequence: 3,
          layerType: 'GLASS',
          glassType: 'CLEAR_FLOAT',
          thicknessMm: centerPaneMm,
          colorHex: '#d8edf5',
          transparency: 0.89,
          label: 'Center Clear Lite',
        },
        {
          layerSequence: 4,
          layerType: 'AIR_GAP',
          thicknessMm: spacerMm,
          spacerMaterial,
          gasFill,
          colorHex: '#aedcf2',
          transparency: 0.1,
          label: `Inner ${gasFill} Cavity`,
        },
        {
          layerSequence: 5,
          layerType: 'GLASS',
          glassType: includeLowE ? 'LOW_E' : 'CLEAR_FLOAT',
          thicknessMm: innerPaneMm,
          colorHex: '#cce7f2',
          transparency: 0.86,
          label: includeLowE ? 'Inner Low-E Lite' : 'Inner Clear Lite',
        },
      ];
    }

    // LAMINATED_IGU (Acoustic Safety Facade IGU)
    return [
      {
        layerSequence: 1,
        layerType: 'GLASS',
        glassType: outerGlassType,
        thicknessMm: outerPaneMm,
        colorHex: outerColor,
        transparency: tintOuter ? 0.56 : 0.86,
        label: 'Outer Laminated Lite #1',
      },
      {
        layerSequence: 2,
        layerType: 'INTERLAYER',
        interlayerType,
        thicknessMm: interlayerMm,
        colorHex: '#e6eff7',
        transparency: 0.6,
        label: `${interlayerType} Safety Interlayer`,
      },
      {
        layerSequence: 3,
        layerType: 'GLASS',
        glassType: 'TEMPERED',
        thicknessMm: outerPaneMm,
        colorHex: '#d4eef7',
        transparency: 0.88,
        label: 'Outer Laminated Lite #2',
      },
      {
        layerSequence: 4,
        layerType: 'AIR_GAP',
        thicknessMm: spacerMm,
        spacerMaterial,
        gasFill,
        colorHex: '#aedcf2',
        transparency: 0.1,
        label: `${gasFill} Cavity + ${spacerMaterial.replace(/_/g, ' ')} Spacer`,
      },
      {
        layerSequence: 5,
        layerType: 'GLASS',
        glassType: includeLowE ? 'LOW_E' : 'TEMPERED',
        thicknessMm: innerPaneMm,
        colorHex: '#cce7f2',
        transparency: 0.86,
        label: includeLowE ? 'Inner Low-E Safety Lite' : 'Inner Tempered Lite',
      },
    ];
  }, [
    assembly,
    outerPaneMm,
    innerPaneMm,
    centerPaneMm,
    includeLowE,
    tintOuter,
    interlayerType,
    interlayerMm,
    spacerMm,
    spacerMaterial,
    gasFill,
  ]);

  const layers = loadedConfigLayers ?? presetLayers;

  const metrics = useMemo(
    () =>
      calculateOpticalThermalMetrics(
        {
          widthMm,
          heightMm,
          thicknessMm: layers.reduce((s, l) => s + l.thicknessMm, 0),
          glassType: loadedConfigLayers
            ? glassType
            : assembly === 'LAMINATED_IGU'
              ? 'DOUBLE_GLAZED'
              : assembly,
          shape,
          cornerRadiusMm,
          customShapePreset,
          bendRadiusMm,
          arcAngleDeg,
          drillHoles,
          spacerMaterial,
          gasFill,
          interlayerType,
          layers,
        },
        layers
      ),
    [
      widthMm,
      heightMm,
      layers,
      loadedConfigLayers,
      glassType,
      assembly,
      shape,
      cornerRadiusMm,
      customShapePreset,
      bendRadiusMm,
      arcAngleDeg,
      drillHoles,
      spacerMaterial,
      gasFill,
      interlayerType,
    ]
  );

  const selectedLayer = layers.find((l) => l.layerSequence === selectedLayerSeq) || null;

  const handleExportDiagram = () => {
    const dataUrl = viewerRef.current?.captureSnapshot();
    if (!dataUrl) return;
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `structural-${assembly.toLowerCase()}-${viewMode}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  const handleExportLayerCsv = () => {
    try {
      const { template, filename } = generateTemplatedDownload({
        category: 'GLASS_SPEC',
        format: 'CSV',
        payload: {
          filenameBase: `structural-stack-${assembly.toLowerCase()}`,
          title: `Structural Glass Layer Stack — ${assembly}`,
          metadata: [
            { label: 'Assembly', value: String(assembly) },
            { label: 'Shape', value: String(shape) },
            { label: 'Glass Type', value: String(glassType) },
            { label: 'Layer Count', value: String(layers.length) },
          ],
          columns: [
            { key: 'Sequence', label: 'Sequence', align: 'right' },
            { key: 'LayerType', label: 'LayerType' },
            { key: 'Label', label: 'Label' },
            { key: 'ThicknessMm', label: 'ThicknessMm', align: 'right' },
            { key: 'GlassType', label: 'GlassType' },
            { key: 'Interlayer', label: 'Interlayer' },
            { key: 'Spacer', label: 'Spacer' },
            { key: 'GasFill', label: 'GasFill' },
          ],
          rows: layers.map((l) => ({
            Sequence: l.layerSequence,
            LayerType: l.layerType,
            Label: l.label || '',
            ThicknessMm: l.thicknessMm,
            GlassType: l.glassType || '',
            Interlayer: l.interlayerType || '',
            Spacer: l.spacerMaterial || '',
            GasFill: l.gasFill || '',
          })),
        },
      });
      toast.success('Layer Stack Exported', `${filename} (${template.name})`);
    } catch (err) {
      if (err instanceof TemplateUnavailableError) {
        toast.error('Template Unavailable', err.reason);
      } else {
        toast.error('Export Failed', err instanceof Error ? err.message : 'Unable to export CSV');
      }
    }
  };

  return (
    <div className="min-h-screen bg-slate-50 p-4 lg:p-6">
      {/* Header */}
      <div className="bg-white rounded-xl border border-slate-200 p-4 mb-4 flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900">Structural Layer Visualizer</h1>
          <p className="text-xs text-slate-500">
            Inspect true Z-axis layer alignment, perimeter IGU spacer geometry, PVB/SGP interlayers,
            and cutaway cross-sections
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <select
            aria-label="Inspect saved configuration"
            value={loadedConfigId}
            onChange={(e) => {
              if (!e.target.value) {
                setLoadedConfigId('');
                setLoadedConfigLayers(null);
                setShape('RECTANGULAR');
                setCornerRadiusMm(0);
                setCustomShapePreset(undefined);
                setBendRadiusMm(undefined);
                setArcAngleDeg(undefined);
                setDrillHoles([]);
                return;
              }
              const found = savedConfigs.find((c) => c.id === e.target.value);
              if (found) applySavedConfiguration(found);
            }}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white text-slate-700"
          >
            <option value="">Custom Stack Presets ({savedConfigs.length} saved configs)</option>
            {savedConfigs.map((cfg) => (
              <option key={cfg.id} value={cfg.id}>
                {cfg.code} — {cfg.name} ({cfg.glassType})
              </option>
            ))}
          </select>

          <select
            value={unit}
            onChange={(e) => setUnit(e.target.value as MeasurementUnit)}
            className="text-xs border border-slate-300 rounded-lg px-2.5 py-2 bg-white"
          >
            <option value="mm">mm</option>
            <option value="cm">cm</option>
            <option value="in">in</option>
            <option value="m">m</option>
          </select>
          <button
            type="button"
            onClick={handleExportLayerCsv}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-700 bg-white border border-slate-300 rounded-lg hover:bg-slate-50"
          >
            <Download className="w-3.5 h-3.5" /> Export Layer CSV
          </button>
          <button
            type="button"
            onClick={handleExportDiagram}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-white bg-blue-600 rounded-lg hover:bg-blue-700"
          >
            <Camera className="w-3.5 h-3.5" /> Export Diagram (.PNG)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Left: Structural Stack Builder */}
        <aside className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <div className="flex items-center gap-2 border-b border-slate-100 pb-2">
            <Layers className="w-4 h-4 text-blue-600" />
            <h2 className="text-sm font-semibold text-slate-900">Glazing Assembly</h2>
          </div>

          <div className="grid grid-cols-2 gap-1.5">
            {(
              [
                ['LAMINATED', 'Laminated'],
                ['DOUBLE_GLAZED', 'Double IGU'],
                ['TRIPLE_GLAZED', 'Triple IGU'],
                ['LAMINATED_IGU', 'Laminated IGU'],
              ] as Array<[AssemblyPreset, string]>
            ).map(([key, label]) => (
              <button
                key={key}
                type="button"
                onClick={() => {
                  setLoadedConfigId('');
                  setLoadedConfigLayers(null);
                  setShape('RECTANGULAR');
                  setCornerRadiusMm(0);
                  setCustomShapePreset(undefined);
                  setBendRadiusMm(undefined);
                  setArcAngleDeg(undefined);
                  setDrillHoles([]);
                  setAssembly(key);
                  setSelectedLayerSeq(null);
                }}
                className={`px-2.5 py-2 rounded-lg text-xs font-medium border transition-colors ${
                  assembly === key
                    ? 'bg-blue-600 text-white border-blue-600'
                    : 'bg-slate-50 text-slate-700 border-slate-200 hover:bg-slate-100'
                }`}
              >
                {label}
              </button>
            ))}
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">Width (mm)</label>
              <input
                type="number"
                min={300}
                max={4000}
                value={widthMm}
                onChange={(e) => setWidthMm(Math.max(300, Number(e.target.value) || 300))}
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">Height (mm)</label>
              <input
                type="number"
                min={300}
                max={4000}
                value={heightMm}
                onChange={(e) => setHeightMm(Math.max(300, Number(e.target.value) || 300))}
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Outer Pane (mm)
              </label>
              <select
                value={outerPaneMm}
                onChange={(e) => setOuterPaneMm(Number(e.target.value))}
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
              >
                {[4, 5, 6, 8, 10, 12].map((v) => (
                  <option key={v} value={v}>
                    {v} mm
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Inner Pane (mm)
              </label>
              <select
                value={innerPaneMm}
                onChange={(e) => setInnerPaneMm(Number(e.target.value))}
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
              >
                {[4, 5, 6, 8, 10, 12].map((v) => (
                  <option key={v} value={v}>
                    {v} mm
                  </option>
                ))}
              </select>
            </div>
          </div>

          {assembly === 'TRIPLE_GLAZED' && (
            <div>
              <label className="block text-[11px] font-medium text-slate-700 mb-1">
                Center Pane (mm)
              </label>
              <select
                value={centerPaneMm}
                onChange={(e) => setCenterPaneMm(Number(e.target.value))}
                className="w-full px-2 py-1.5 text-xs border border-slate-300 rounded-lg"
              >
                {[4, 5, 6, 8].map((v) => (
                  <option key={v} value={v}>
                    {v} mm
                  </option>
                ))}
              </select>
            </div>
          )}

          {(assembly === 'LAMINATED' || assembly === 'LAMINATED_IGU') && (
            <div className="grid grid-cols-2 gap-2 p-2.5 rounded-lg bg-indigo-50 border border-indigo-200">
              <div>
                <label className="block text-[11px] text-indigo-900 font-medium mb-1">
                  Interlayer
                </label>
                <select
                  value={interlayerType}
                  onChange={(e) => setInterlayerType(e.target.value as InterlayerType)}
                  className="w-full px-2 py-1 text-xs border border-indigo-300 rounded bg-white"
                >
                  <option value="PVB">PVB</option>
                  <option value="SGP">SentryGlas (SGP)</option>
                  <option value="EVA">EVA</option>
                  <option value="ACOUSTIC_PVB">Acoustic PVB</option>
                </select>
              </div>
              <div>
                <label className="block text-[11px] text-indigo-900 font-medium mb-1">
                  Thick (mm)
                </label>
                <select
                  value={interlayerMm}
                  onChange={(e) => setInterlayerMm(Number(e.target.value))}
                  className="w-full px-2 py-1 text-xs border border-indigo-300 rounded bg-white"
                >
                  <option value={0.38}>0.38 mm</option>
                  <option value={0.76}>0.76 mm</option>
                  <option value={1.52}>1.52 mm</option>
                  <option value={2.28}>2.28 mm</option>
                </select>
              </div>
            </div>
          )}

          {assembly !== 'LAMINATED' && (
            <div className="space-y-2 p-2.5 rounded-lg bg-emerald-50 border border-emerald-200">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] text-emerald-900 font-medium mb-1">
                    Cavity (mm)
                  </label>
                  <select
                    value={spacerMm}
                    onChange={(e) => setSpacerMm(Number(e.target.value))}
                    className="w-full px-2 py-1 text-xs border border-emerald-300 rounded bg-white"
                  >
                    {[6, 9, 12, 16, 20].map((v) => (
                      <option key={v} value={v}>
                        {v} mm
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-[11px] text-emerald-900 font-medium mb-1">
                    Gas Fill
                  </label>
                  <select
                    value={gasFill}
                    onChange={(e) => setGasFill(e.target.value as GasFillType)}
                    className="w-full px-2 py-1 text-xs border border-emerald-300 rounded bg-white"
                  >
                    <option value="ARGON">Argon 90%</option>
                    <option value="AIR">Dry Air</option>
                    <option value="KRYPTON">Krypton 90%</option>
                  </select>
                </div>
              </div>
              <div>
                <label className="block text-[11px] text-emerald-900 font-medium mb-1">
                  Perimeter Spacer Bar
                </label>
                <select
                  value={spacerMaterial}
                  onChange={(e) => setSpacerMaterial(e.target.value as SpacerMaterial)}
                  className="w-full px-2 py-1 text-xs border border-emerald-300 rounded bg-white"
                >
                  <option value="ALUMINUM">Anodized Aluminum</option>
                  <option value="WARM_EDGE">Warm-Edge Composite</option>
                  <option value="STAINLESS_STEEL">Stainless Steel</option>
                </select>
              </div>
            </div>
          )}

          <div className="space-y-2 pt-1">
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={includeLowE}
                onChange={(e) => setIncludeLowE(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Include Low-E Thermal Coating</span>
            </label>
            <label className="flex items-center gap-2 text-xs text-slate-700 cursor-pointer">
              <input
                type="checkbox"
                checked={tintOuter}
                onChange={(e) => setTintOuter(e.target.checked)}
                className="rounded border-slate-300"
              />
              <span>Solar Control Tinted Outer Lite</span>
            </label>
          </div>
        </aside>

        {/* Center: Real 3D Structural Viewer */}
        <section className="lg:col-span-6 flex flex-col gap-3">
          <div className="bg-white rounded-xl border border-slate-200 px-3 py-2 flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-1 bg-slate-100 p-1 rounded-lg">
              {(
                [
                  ['assembled', 'Assembled'],
                  ['exploded', 'Exploded Z-Axis'],
                  ['cross-section', 'Cross-Section Cutaway'],
                ] as Array<[ViewerMode, string]>
              ).map(([mode, label]) => (
                <button
                  key={mode}
                  type="button"
                  onClick={() => setViewMode(mode)}
                  className={`px-3 py-1 rounded-md text-xs font-medium ${
                    viewMode === mode
                      ? 'bg-blue-600 text-white shadow-sm'
                      : 'text-slate-700 hover:bg-slate-200'
                  }`}
                >
                  {label}
                </button>
              ))}
            </div>

            {viewMode === 'exploded' && (
              <div className="flex items-center gap-2 text-xs text-slate-600">
                <span>Separation</span>
                <input
                  type="range"
                  min={0.2}
                  max={2.0}
                  step={0.1}
                  value={explosionFactor}
                  onChange={(e) => setExplosionFactor(Number(e.target.value))}
                  className="w-24"
                />
              </div>
            )}
          </div>

          <div className="flex-1 min-h-[480px]">
            <StructuralViewer
              ref={viewerRef}
              layers={layers}
              widthMm={widthMm}
              heightMm={heightMm}
              shape={shape}
              glassType={loadedConfigLayers ? glassType : assembly === 'LAMINATED_IGU' ? 'DOUBLE_GLAZED' : assembly}
              cornerRadiusMm={cornerRadiusMm}
              customShapePreset={customShapePreset}
              drillHoles={drillHoles}
              bendRadiusMm={bendRadiusMm}
              arcAngleDeg={arcAngleDeg}
              edgeType={edgeType}
              viewMode={viewMode}
              explosionFactor={explosionFactor}
              unit={unit}
              selectedLayerSequence={selectedLayerSeq}
              onSelectLayer={(l) => setSelectedLayerSeq(l.layerSequence)}
            />
          </div>
        </section>

        {/* Right: Layer Breakdown & Thermal/Acoustic Performance */}
        <aside className="lg:col-span-3 bg-white rounded-xl border border-slate-200 p-4 space-y-4">
          <h2 className="text-sm font-semibold text-slate-900 border-b border-slate-100 pb-2">
            Stack Specifications
          </h2>

          <div className="space-y-3">
            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-slate-500 mb-1">
                Exact Geometry &amp; Nominal Mass
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-[10px] text-slate-500">Total Depth</div>
                  <div className="font-bold text-slate-900">
                    {formatDimension(metrics.totalThicknessMm, unit)}
                  </div>
                </div>
                <div className="p-2.5 bg-slate-50 rounded-lg border border-slate-200">
                  <div className="text-[10px] text-slate-500">Nominal Mass</div>
                  <div className="font-bold text-slate-900">{metrics.weightKg} kg</div>
                </div>
              </div>
            </div>

            <div>
              <div className="text-[10px] font-semibold uppercase tracking-wide text-amber-800 mb-1">
                Preliminary Estimates (Non-Certified)
              </div>
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 bg-amber-50/50 rounded-lg border border-amber-200">
                  <div className="text-[10px] text-slate-500">Est. U-Value</div>
                  <div className="font-bold text-blue-700">~{metrics.uValueWm2K} W/m²K</div>
                </div>
                <div className="p-2.5 bg-amber-50/50 rounded-lg border border-amber-200">
                  <div className="text-[10px] text-slate-500">Est. SHGC / VT</div>
                  <div className="font-bold text-emerald-700">
                    ~{metrics.shgc} / ~{metrics.visibleTransmittancePct}%
                  </div>
                </div>
              </div>
              <p className="mt-2 p-2 rounded-lg bg-amber-50 border border-amber-200 text-[10px] leading-snug text-amber-900">
                {metrics.estimateDisclaimer}
              </p>
            </div>
          </div>

          <div className="space-y-2">
            <div className="text-xs font-semibold text-slate-800">
              Layer Stack ({layers.length} layers, Outer → Inner)
            </div>
            {layers.map((layer) => (
              <button
                key={layer.layerSequence}
                type="button"
                onClick={() => setSelectedLayerSeq(layer.layerSequence)}
                className={`w-full text-left p-2.5 rounded-lg border transition-colors ${
                  selectedLayerSeq === layer.layerSequence
                    ? 'border-blue-500 bg-blue-50'
                    : 'border-slate-200 bg-slate-50 hover:bg-slate-100'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 truncate">
                    L{layer.layerSequence}: {layer.label}
                  </span>
                  <span className="text-xs font-mono font-semibold text-slate-800 shrink-0">
                    {formatDimension(layer.thicknessMm, unit)}
                  </span>
                </div>
                <div className="text-[11px] text-slate-500 mt-0.5">{layer.layerType}</div>
              </button>
            ))}
          </div>

          {selectedLayer && (
            <div className="p-3 rounded-lg bg-blue-50 border border-blue-200 text-xs space-y-1">
              <div className="font-semibold text-blue-900">
                Selected Layer #{selectedLayer.layerSequence}
              </div>
              <div className="text-blue-800">{selectedLayer.label}</div>
              <div className="text-[11px] text-blue-700">
                Type: {selectedLayer.layerType} • Thickness:{' '}
                {formatDimension(selectedLayer.thicknessMm, unit)}
              </div>
            </div>
          )}
        </aside>
      </div>
    </div>
  );
};

export default StructuralVisualizer;
