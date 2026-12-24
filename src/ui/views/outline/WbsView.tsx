// The "wbs" kind of view: the breakdown of a project as a diagram, top-down
// like an organisation chart or as an indented outline. Fold a branch, zoom
// and pan, read the count and the progress of each node, add a child in
// place, drag a node onto another to restructure, save the drawing as SVG or
// PNG. The tiers are those the pack configures; the tree is the one the
// Tasks grid shows, with the same codes.
import type { JSX } from 'preact';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { outlineModel } from '../../../application/outline/context';
import { addRow, moveRows } from '../../../application/outline/gestures';
import type { Result } from '../../../domain/model/records';
import { diagramSvg, layoutDiagram, type DiagramBox, type DiagramMode, type SvgTexts } from '../../../domain/outline/diagram';
import type { DropPosition } from '../../../domain/outline/moves';
import { Button, IconButton } from '../../kit/Button';
import { EmptyState } from '../../kit/EmptyState';
import { Icon } from '../../kit/icons';
import { Segmented } from '../../kit/Segmented';
import { useApp, useDataVersion } from '../../shell/app-context';
import type { ViewProps } from '../../shell/plugins';
import { exportPng, themeOf } from './export';
import { outlineUi, servicesOf, useOutlineUi } from './state';

const ZOOMS = [0.4, 0.5, 0.65, 0.8, 1, 1.25, 1.5, 2];
const MARGIN = 24;

export function WbsView({ view, projectId }: ViewProps): JSX.Element {
  const app = useApp();
  const { t, ws } = app;
  const version = useDataVersion();
  useOutlineUi();
  const services = useMemo(() => servicesOf(app), [app]);
  const [mode, setMode] = useState<DiagramMode>(view.options?.mode === 'outline' ? 'outline' : 'chart');
  const [zoom, setZoom] = useState(1);
  const [offset, setOffset] = useState({ x: MARGIN, y: MARGIN });
  const [selected, setSelected] = useState<string | null>(null);
  const [adding, setAdding] = useState<{ key: string; text: string } | null>(null);
  const [drop, setDrop] = useState<{ key: string; position: DropPosition } | null>(null);
  const canvas = useRef<HTMLDivElement>(null);
  const pan = useRef<{ x: number; y: number; left: number; top: number } | null>(null);
  const dragged = useRef<string | null>(null);
  const folded = outlineUi.folded(projectId);
  const readOnly = ws.store.readOnly();

  const model = useMemo(() => outlineModel(services, projectId), [services, projectId, version]);
  const diagram = useMemo(() => (model ? layoutDiagram(model.outline, model.rollUps, folded, mode) : null), [model, folded, mode]);
  // The first showing fits the width of the drawing to the screen, never above its natural size.
  const fitted = useRef(false);
  const fit = (): void => {
    const box = canvas.current?.getBoundingClientRect();
    if (!box || !diagram) return;
    const scale = Math.min(1, (box.width - MARGIN * 2) / Math.max(1, diagram.width));
    const next = Math.max(ZOOMS[0]!, Math.round(scale * 100) / 100);
    setZoom(next);
    setOffset({ x: Math.max(MARGIN, (box.width - diagram.width * next) / 2), y: MARGIN });
  };
  useEffect(() => {
    if (fitted.current || !diagram) return;
    fitted.current = true;
    fit();
  }, [diagram]);

  if (!model || !diagram) return <EmptyState title={t('outline.none')} />;
  const { outline } = model;
  const itemDef = ws.store.entityDef(model.ctx.options.item.entity);
  const say = (result: Result<unknown>): void => { if (!result.ok) app.notifier.note(app.say(result.refusal), { level: 'warning' }); };
  const step = (delta: number): void => {
    const at = ZOOMS.findIndex((value) => value >= zoom - 0.001);
    setZoom(ZOOMS[Math.min(ZOOMS.length - 1, Math.max(0, (at < 0 ? ZOOMS.length - 1 : at) + delta))]!);
  };
  const parents = outline.nodes.filter((node) => node.children.length > 0).map((node) => node.key);
  const svgTexts: SvgTexts = {
    count: (done, leaves) => t('outline.wbs.count', { done, leaves }),
    hidden: (count) => t('outline.wbs.hidden', { count }),
    late: (count) => t('outline.wbs.late', { count }),
  };
  const fileName = (extension: string): string => `WBS ${outline.root.title.replace(/[\\/:*?"<>|]+/g, ' ').trim()}.${extension}`;
  const svg = (): string => diagramSvg(diagram, svgTexts, themeOf(canvas.current));
  const saveSvg = (): void => {
    app.env.files.saveText(fileName('svg'), svg(), 'image/svg+xml');
    app.notifier.note(t('records.exported', { file: fileName('svg') }));
  };
  const savePng = (): void => {
    void exportPng(svg(), diagram.width + 32, diagram.height + 32).then((bytes) => {
      if (!bytes) return void app.notifier.note(t('outline.wbs.pngFailed'), { level: 'warning' });
      app.env.files.saveBytes(fileName('png'), bytes, 'image/png');
      app.notifier.note(t('records.exported', { file: fileName('png') }));
    });
  };

  const open = (box: DiagramBox): void => {
    const node = outline.byKey.get(box.key);
    if (!node) return;
    if (node.kind === 'root') app.openRecord(node.entity, node.id);
    else app.openRecord(node.entity, node.id, outline.nodes.filter((other) => other.entity === node.entity).map((other) => other.id));
  };
  const commitAdd = (): void => {
    if (!adding) return;
    const title = adding.text.trim();
    const key = adding.key;
    setAdding(null);
    if (title === '') return;
    const added = addRow(services, projectId, title, { parentKey: key }, { label: t('gesture.create', { label: itemDef?.label ?? '' }) });
    if (!added.ok) return say(added);
    if (added.value.form) app.openCreate(added.value.form.entity, added.value.form.values, added.value.form.hidden);
    else if (folded.has(key)) outlineUi.toggle(projectId, key);
  };
  const positionOf = (event: DragEvent, box: DiagramBox): DropPosition => {
    const rect = (event.currentTarget as HTMLElement).getBoundingClientRect();
    if (box.kind === 'root') return 'inside';
    // In a chart siblings stand side by side; in a stack or an outline, one under the other.
    const stacked = mode === 'outline' || !box.hasChildren || box.collapsed;
    const ratio = stacked ? (event.clientY - rect.top) / Math.max(1, rect.height) : (event.clientX - rect.left) / Math.max(1, rect.width);
    return ratio < 0.25 ? 'before' : ratio > 0.75 ? 'after' : 'inside';
  };

  return (
    <section class="wbs" data-testid={`view-${view.id}`} aria-label={view.label}>
      <div class="records__bar">
        <Segmented<DiagramMode>
          label={t('outline.wbs.mode')} value={mode} onChange={(next) => { setMode(next); fitted.current = false; }}
          options={[{ value: 'chart', label: t('outline.wbs.chart') }, { value: 'outline', label: t('outline.wbs.outline') }]}
        />
        <span class="records__counter" data-testid="wbs-counter">{t('outline.wbs.nodes', { count: outline.nodes.length })}</span>
        <div class="records__actions" role="toolbar" aria-label={t('records.actions')}>
          <IconButton size="sm" icon="chevronUp" label={t('outline.collapseAll')} disabled={parents.length === 0} onClick={() => outlineUi.setFolded(projectId, parents)} data-testid="wbs-collapse-all" />
          <IconButton size="sm" icon="chevronDown" label={t('outline.expandAll')} disabled={folded.size === 0} onClick={() => outlineUi.setFolded(projectId, [])} data-testid="wbs-expand-all" />
          <span class="records__sep" aria-hidden="true" />
          <Button size="sm" variant="ghost" onClick={() => step(-1)} disabled={zoom <= ZOOMS[0]!} data-testid="wbs-zoom-out">−</Button>
          <span class="wbs__zoom" data-testid="wbs-zoom">{Math.round(zoom * 100)} %</span>
          <Button size="sm" variant="ghost" onClick={() => step(1)} disabled={zoom >= ZOOMS[ZOOMS.length - 1]!} data-testid="wbs-zoom-in">+</Button>
          <Button size="sm" variant="ghost" onClick={fit} data-testid="wbs-fit">{t('outline.wbs.fit')}</Button>
          <span class="records__sep" aria-hidden="true" />
          <Button size="sm" variant="secondary" icon="download" onClick={saveSvg} data-testid="wbs-export-svg">SVG</Button>
          <Button size="sm" variant="secondary" icon="download" onClick={savePng} data-testid="wbs-export-png">PNG</Button>
          <IconButton size="sm" icon="settings" label={t('outline.options')} onClick={() => outlineUi.set({ options: true })} data-testid="wbs-options" />
        </div>
      </div>
      <div
        ref={canvas} class={`wbs__canvas${pan.current ? ' wbs__canvas--panning' : ''}`} data-testid="wbs-canvas" data-mode={mode}
        onWheel={(event) => {
          if (!event.ctrlKey && !event.metaKey) {
            setOffset({ x: offset.x - event.deltaX, y: offset.y - event.deltaY });
          } else step(event.deltaY < 0 ? 1 : -1);
          event.preventDefault();
        }}
        onPointerDown={(event) => {
          if ((event.target as HTMLElement).closest('.wbs__node, input, button')) return;
          pan.current = { x: event.clientX, y: event.clientY, left: offset.x, top: offset.y };
          (event.currentTarget as HTMLElement).setPointerCapture(event.pointerId);
          setSelected(null);
        }}
        onPointerMove={(event) => { if (pan.current) setOffset({ x: pan.current.left + event.clientX - pan.current.x, y: pan.current.top + event.clientY - pan.current.y }); }}
        onPointerUp={() => { pan.current = null; }}
      >
        <div class="wbs__stage" style={{ width: `${diagram.width}px`, height: `${diagram.height}px`, transform: `translate(${offset.x}px, ${offset.y}px) scale(${zoom})` }}>
          <svg class="wbs__links" width={diagram.width} height={diagram.height} aria-hidden="true">
            {diagram.links.map((link) => <polyline key={`${link.from}>${link.to}`} points={link.points.map(([x, y]) => `${x},${y}`).join(' ')} />)}
          </svg>
          {diagram.boxes.map((box) => (
            <div
              key={box.key} class={`wbs__node wbs__node--${box.kind}${selected === box.key ? ' wbs__node--selected' : ''}${box.late > 0 ? ' wbs__node--late' : ''}`}
              data-testid="wbs-node" data-code={box.code} data-kind={box.kind} data-drop={drop?.key === box.key ? drop.position : undefined}
              style={{ left: `${box.x}px`, top: `${box.y}px`, width: `${box.width}px`, height: `${box.height}px`, borderColor: box.color }}
              tabIndex={0} role="treeitem" aria-label={`${box.code} ${box.title}`} aria-expanded={box.hasChildren ? !box.collapsed : undefined}
              draggable={!readOnly.on && box.kind !== 'root'}
              onClick={() => setSelected(box.key)} onDblClick={() => open(box)}
              onKeyDown={(event) => {
                if (event.key === 'Enter') open(box);
                else if ((event.key === 'ArrowLeft' || event.key === 'ArrowRight') && box.hasChildren && box.collapsed === (event.key === 'ArrowRight')) outlineUi.toggle(projectId, box.key);
              }}
              onDragStart={(event) => { dragged.current = box.key; event.dataTransfer?.setData('text/plain', box.title); }}
              onDragEnd={() => { dragged.current = null; setDrop(null); }}
              onDragOver={(event) => {
                if (!dragged.current || dragged.current === box.key) return;
                event.preventDefault();
                const position = positionOf(event, box);
                if (drop?.key !== box.key || drop.position !== position) setDrop({ key: box.key, position });
              }}
              onDrop={(event) => {
                const key = dragged.current;
                dragged.current = null;
                setDrop(null);
                if (!key || key === box.key) return;
                event.preventDefault();
                say(moveRows(services, projectId, [key], box.key, positionOf(event, box), { label: t('outline.gesture.move', { label: itemDef?.label ?? '' }) }));
              }}
            >
              {box.color ? <span class="wbs__band" style={{ background: box.color }} /> : null}
              <span class="wbs__head">
                <span class="wbs__code">{box.code}</span>
                <span class="wbs__count">
                  {box.late > 0 ? <span class="wbs__late" title={t('outline.wbs.late', { count: box.late })}><Icon name="warning" size="sm" />{box.late}</span> : null}
                  {box.hasChildren ? t('outline.wbs.count', { done: box.done, leaves: box.leaves }) : ''}
                </span>
              </span>
              <span class="wbs__title" title={box.title}>{box.title}</span>
              {box.progress !== null ? (
                <span class="wbs__progress" role="img" aria-label={t('outline.wbs.progress', { percent: Math.round(box.progress) })}>
                  <span style={{ width: `${Math.min(100, Math.max(0, box.progress))}%` }} />
                </span>
              ) : null}
              {box.hasChildren ? (
                <button
                  type="button" class="wbs__toggle" data-testid="wbs-toggle" aria-label={t(box.collapsed ? 'outline.expand' : 'outline.collapse', { title: box.title })}
                  onClick={(event) => { event.stopPropagation(); outlineUi.toggle(projectId, box.key); }}
                >
                  {box.collapsed ? `+${box.hidden}` : '−'}
                </button>
              ) : null}
              {!readOnly.on && box.kind !== 'subItem' ? (
                <button
                  type="button" class="wbs__add" data-testid="wbs-add" aria-label={t('outline.addChildOf', { title: box.title })} title={t('outline.addChildOf', { title: box.title })}
                  onClick={(event) => { event.stopPropagation(); setAdding({ key: box.key, text: '' }); }}
                >
                  <Icon name="plus" size="sm" />
                </button>
              ) : null}
              {adding?.key === box.key ? (
                <input
                  class="input wbs__input" data-testid="wbs-add-input" value={adding.text} placeholder={t('outline.wbs.addPlaceholder')} aria-label={t('outline.addChildOf', { title: box.title })}
                  ref={(element) => element?.focus({ preventScroll: true })}
                  onClick={(event) => event.stopPropagation()} onDblClick={(event) => event.stopPropagation()}
                  onInput={(event) => setAdding({ key: box.key, text: event.currentTarget.value })}
                  onKeyDown={(event) => {
                    event.stopPropagation();
                    if (event.key === 'Enter') commitAdd();
                    else if (event.key === 'Escape') setAdding(null);
                  }}
                  onBlur={() => setAdding(null)}
                />
              ) : null}
            </div>
          ))}
        </div>
      </div>
      <p class="wbs__hint">{t('outline.wbs.hint')}</p>
    </section>
  );
}
