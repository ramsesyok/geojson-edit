import { useMemo, useState } from 'react';
import type Feature from 'ol/Feature';
import { getUid } from 'ol/util';
import type { Tool } from './map/MapController';

const ADD_TOOLS: { type: Tool; label: string }[] = [
  { type: 'Point', label: '• 点' },
  { type: 'LineString', label: '╱ 線' },
  { type: 'Polygon', label: '▰ 面' },
  { type: 'Circle', label: '◯ 円' },
];

type SortKey = 'name' | 'type';

const SORTS: { key: SortKey; label: string }[] = [
  { key: 'name', label: '名前順' },
  { key: 'type', label: '種別順' },
];

function geomLabel(type: string | undefined): string {
  switch (type) {
    case 'Point':
    case 'MultiPoint':
      return '点';
    case 'LineString':
    case 'MultiLineString':
      return '線';
    case 'Circle':
      return '円';
    default:
      return '面';
  }
}

/** Sort weight for 種別順: 点 → 線 → 面 → 円, matching the add menu. */
function geomRank(type: string | undefined): number {
  switch (type) {
    case 'Point':
    case 'MultiPoint':
      return 0;
    case 'LineString':
    case 'MultiLineString':
      return 1;
    case 'Circle':
      return 3;
    default:
      return 2;
  }
}

/** The feature's `name`, or '' when unset — such features sort to the end. */
function featureName(feature: Feature): string {
  const name = feature.get('name');
  return typeof name === 'string' ? name.trim() : '';
}

/** Display name for a feature: its `name`, else "<type> #<index>". */
function featureLabel(feature: Feature, index: number): string {
  const name = featureName(feature);
  if (name !== '') {
    return name;
  }
  return `${geomLabel(feature.getGeometry()?.getType())} #${index + 1}`;
}

/**
 * Named features first (ascending), unnamed ones after in document order.
 * `index` is the position in the file, which also fixes the "#N" label, so it
 * stays stable no matter how the list is sorted.
 */
function compareByName(a: SortEntry, b: SortEntry): number {
  if (a.name === '' || b.name === '') {
    if (a.name !== '') {
      return -1;
    }
    if (b.name !== '') {
      return 1;
    }
    return a.index - b.index;
  }
  return a.name.localeCompare(b.name, 'ja', { numeric: true }) || a.index - b.index;
}

function compareByType(a: SortEntry, b: SortEntry): number {
  return geomRank(a.geomType) - geomRank(b.geomType) || compareByName(a, b);
}

type SortEntry = {
  feature: Feature;
  /** Position in the document, kept for labelling and as a stable tiebreak. */
  index: number;
  name: string;
  geomType: string | undefined;
};

// Explicitly-colored SVG icons (via currentColor) so they read on any theme,
// unlike emoji glyphs which render in their own (often dark) colors.
function EditIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M11.3 2.3l2.4 2.4M12.5 1.1l2.4 2.4-8.3 8.3-3.2.8.8-3.2 8.3-8.3z" />
    </svg>
  );
}
function TrashIcon(): JSX.Element {
  return (
    <svg viewBox="0 0 16 16" width="14" height="14" fill="none" stroke="currentColor"
      strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M2.5 4h11M6 4V2.5h4V4M4.5 4l.6 9.5h5.8L11.5 4M6.5 6.5v5M9.5 6.5v5" />
    </svg>
  );
}

/** Geometry glyph shown at the head of each row, so 種別順 reads at a glance. */
function GeomIcon({ type }: { type: string | undefined }): JSX.Element {
  const label = geomLabel(type);
  return (
    <svg viewBox="0 0 16 16" width="13" height="13" className="fp-geom" fill="none"
      stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"
      role="img" aria-label={label}>
      <title>{label}</title>
      {label === '点' && <circle cx="8" cy="8" r="3.2" fill="currentColor" stroke="none" />}
      {label === '線' && <path d="M2.5 12.5l4-5.5 3 2.5 4-6.5" />}
      {label === '面' && <path d="M8 2.5l5.5 4-2 6.5h-7l-2-6.5z" />}
      {label === '円' && <circle cx="8" cy="8" r="5" />}
    </svg>
  );
}

export function FeaturePanel({
  features,
  selected,
  activeTool,
  onAdd,
  onSelect,
  onDelete,
  onOpenSettings,
}: {
  features: Feature[];
  selected: Feature | null;
  activeTool: Tool;
  onAdd: (type: Tool) => void;
  onSelect: (feature: Feature) => void;
  onDelete: (feature: Feature) => void;
  onOpenSettings: () => void;
}): JSX.Element {
  const [menuOpen, setMenuOpen] = useState(false);
  const [sortKey, setSortKey] = useState<SortKey>('name');
  const drawing = ADD_TOOLS.find((t) => t.type === activeTool);

  const sorted = useMemo(() => {
    const entries: SortEntry[] = features.map((feature, index) => ({
      feature,
      index,
      name: featureName(feature),
      geomType: feature.getGeometry()?.getType(),
    }));
    return entries.sort(sortKey === 'type' ? compareByType : compareByName);
  }, [features, sortKey]);

  return (
    <div className="feature-panel">
      <div className="fp-section">
        <button
          type="button"
          className={drawing ? 'fp-add-toggle active' : 'fp-add-toggle'}
          onClick={() => setMenuOpen((o) => !o)}
        >
          <span>{drawing ? `作図中: ${drawing.label}` : '＋ 新規Feature追加'}</span>
          <span className="fp-caret">▾</span>
        </button>
        {menuOpen && (
          <>
            <div className="fp-menu-backdrop" onClick={() => setMenuOpen(false)} />
            <div className="fp-menu" role="menu">
              {ADD_TOOLS.map((t) => (
                <button
                  key={t.type}
                  type="button"
                  className="fp-menu-item"
                  role="menuitem"
                  onClick={() => {
                    onAdd(t.type);
                    setMenuOpen(false);
                  }}
                >
                  {t.label}
                </button>
              ))}
            </div>
          </>
        )}
      </div>

      <div className="fp-list-header">
        <span>Feature 一覧 ({features.length})</span>
        <label className="fp-sort">
          並び:
          <select
            value={sortKey}
            onChange={(e) => setSortKey(e.target.value as SortKey)}
            aria-label="Feature 一覧の並び順"
          >
            {SORTS.map((s) => (
              <option key={s.key} value={s.key}>
                {s.label}
              </option>
            ))}
          </select>
        </label>
      </div>
      <div className="fp-list">
        {features.length === 0 ? (
          <div className="fp-empty">地物がありません。「新規Feature追加」から作成します。</div>
        ) : (
          sorted.map(({ feature, index, geomType }) => {
            const label = featureLabel(feature, index);
            return (
              <div
                key={getUid(feature)}
                className={feature === selected ? 'fp-item selected' : 'fp-item'}
                onClick={() => onSelect(feature)}
              >
                <GeomIcon type={geomType} />
                <span className="fp-item-label" title={label}>
                  {label}
                </span>
                <button
                  type="button"
                  className="fp-icon fp-edit"
                  title="編集"
                  aria-label="編集"
                  onClick={(e) => {
                    e.stopPropagation();
                    onSelect(feature);
                  }}
                >
                  <EditIcon />
                </button>
                <button
                  type="button"
                  className="fp-icon fp-del"
                  title="削除"
                  aria-label="削除"
                  onClick={(e) => {
                    e.stopPropagation();
                    onDelete(feature);
                  }}
                >
                  <TrashIcon />
                </button>
              </div>
            );
          })
        )}
      </div>

      <div className="fp-footer">
        <button type="button" className="fp-settings" onClick={onOpenSettings}>
          フィールド設定を開く
        </button>
      </div>
    </div>
  );
}
