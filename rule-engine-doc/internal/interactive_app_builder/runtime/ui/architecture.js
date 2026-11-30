/**
 * The tab "Architecture": the parts of the Rules Engine as blocks, and what connects them.
 *
 *   Browser
 *     ↓
 *   Axon Ivy Engine (one JVM)
 *     Axon Ivy Portal    (Rule Management)
 *     ┆ calls Portal/RuleManagement
 *     rule-engine-demo   (your project)
 *     rule-engine        (connector)  ⇄ Java call   Libraries of the connector (Apache KIE)
 *     Files of the application                         DMN engine (JitDmnEngine)
 *     rule-engine-editor (DMN editor dialog)
 *
 * The DMN engine of the Kogito JIT executor is a Maven dependency of rule-engine: it runs inside the Axon Ivy
 * Engine, there is no container and no URL. The diagram is live: it shows the stored versions, the files of the
 * project, the settings of the connector and the last call. A walkthrough lights blocks and lets a link flow
 * (setFocus); a learner selects a block to read what is in it, in a drawer on the right.
 *
 * Blocks and link labels carry data-arch="<id>", which is what the walkthrough points at
 * ('arch:demo', 'arch:call'):
 *   frames  ivy (the engine), kie (the libraries of the connector, beside its projects)
 *   blocks  portal, demo, connector, files, editor, engine, browser
 *   links   call (connector ⇄ engine), ui (browser → editor),
 *           callable (portal → connector, along the side of the projects)
 */
import { h, clear, brief } from '../util.js';
import { icon } from './icons.js';
import { readSettings } from '../model/runner.js';
import { parseYaml } from '../model/yaml.js';

const SVG = 'http://www.w3.org/2000/svg';
/** The release of Apache KIE that rule-engine depends on: kie-dmn-core and kie-dmn-validation. */
const KIE = '10.2.0';
/** The frames: their details show their subtitle, not the sentence of a block. */
const FRAMES = ['ivy', 'kie'];
/** From this width of the tab on, the details stand beside the diagram (and leave it 840 px). */
const DETAILS_BESIDE = 1180;
/** How far the camera of a walkthrough zooms in and out. */
const ZOOM = { max: 1.2, min: 0.5 };
/** Room around what the camera frames, and between it and the note. */
const FRAME_PAD = 20;

/** A result in a few words: a structure by its values, e.g. 2 · Silver customer. */
const compact = value => (value !== null && typeof value === 'object' && !Array.isArray(value)
  ? Object.keys(value).map(key => (value[key] !== null && typeof value[key] === 'object' ? '…' : String(value[key]))).join(' · ')
  : brief(value));

/**
 * from → to; `both`: a second line carries the answer back; `side`: runs along the left
 * edge of the blocks in between, its label stands in the row below `from`.
 */
const LINKS = [
  { id: 'callable', from: 'portal', to: 'connector', side: true },
  { id: 'call', from: 'connector', to: 'engine', both: true },
  { id: 'ui', from: 'browser', to: 'editor' }
];

const svg = (name, attrs) => {
  const node = document.createElementNS(SVG, name);
  Object.keys(attrs || {}).forEach(key => node.setAttribute(key, attrs[key]));
  return node;
};

/**
 * The way of a link between two boxes: straight when they face each other, else with two
 * corners. `offset` moves it sideways, for the second line of a link that goes both ways.
 */
function route(a, b, offset = 0) {
  if (a.right <= b.left || b.right <= a.left) {
    const forward = a.right <= b.left;
    const x1 = forward ? a.right : a.left;
    const x2 = forward ? b.left : b.right;
    const y1 = a.top + a.height / 2 + offset;
    const y2 = b.top + b.height / 2 + offset;
    const middle = (x1 + x2) / 2 + (Math.abs(y1 - y2) < 1 ? 0 : offset * (y2 < y1 ? 1 : -1) * (forward ? 1 : -1));
    return { points: [[x1, y1], [middle, y1], [middle, y2], [x2, y2]], label: [(x1 + x2) / 2, (y1 + y2) / 2 - offset] };
  }
  const down = a.bottom <= b.top;
  const y1 = down ? a.bottom : a.top;
  const y2 = down ? b.top : b.bottom;
  const x1 = a.left + a.width / 2 + offset;
  const x2 = b.left + b.width / 2 + offset;
  const middle = (y1 + y2) / 2 + (Math.abs(x1 - x2) < 1 ? 0 : offset * (x2 < x1 ? 1 : -1) * (down ? 1 : -1));
  return { points: [[x1, y1], [x1, middle], [x2, middle], [x2, y2]], label: [(x1 + x2) / 2 - offset, (y1 + y2) / 2] };
}

const pathOf = points => points.map((p, i) => (i ? 'L' : 'M') + Math.round(p[0]) + ' ' + Math.round(p[1])).join(' ');

/** A small arrow head at the end of the points, in the direction of their last segment. */
function headOf(points) {
  const [x, y] = points[points.length - 1];
  let i = points.length - 2;
  while (i > 0 && Math.abs(points[i][0] - x) < 1 && Math.abs(points[i][1] - y) < 1) i--;
  const dx = Math.sign(Math.round(x - points[i][0]));
  const dy = Math.sign(Math.round(y - points[i][1]));
  const s = 7;
  const w = 4;
  return dx
    ? 'M' + x + ' ' + y + ' l' + -dx * s + ' ' + -w + ' v' + 2 * w + ' z'
    : 'M' + x + ' ' + y + ' l' + -w + ' ' + -dy * s + ' h' + 2 * w + ' z';
}

export class ArchitectureView {
  /** @param {Object} app  the DesignerApp  @param {HTMLElement} host  the editor of the tab */
  constructor(app, host) {
    this.app = app;
    this.host = host;
    this.nodes = {}; // blocks and link labels by id
    this.live = {}; // the line of a block that shows the current state
    this.paths = {}; // link id → { out, back, label }
    this.focus = null; // what a walkthrough lights: { lit, flow, label }
    this.camera = null; // what a note of a walkthrough is about: { ids, note }, see frame()
    this.frameKey = '';
    this.selection = null;
    this.call = null; // the last call of a Business Rule Task
    this.observer = typeof ResizeObserver === 'function' ? new ResizeObserver(() => this.layout()) : null;
    // the details close with their button, with Escape, or with a click anywhere but on a block
    this.onClick = event => {
      if (!this.selection) return;
      const target = event.target;
      if (target && target.closest && target.closest('.arch-block, .arch-frame-head, .arch-details')) return;
      this.show(null);
    };
    this.onKey = event => {
      if (event.key !== 'Escape' || !this.selection) return;
      event.preventDefault(); // the walkthrough dialog around the simulator stays open
      event.stopPropagation();
      this.close();
    };
    host.addEventListener('click', this.onClick);
    host.addEventListener('keydown', this.onKey);
  }

  // ── building ────────────────────────────────────────────────────────────────

  render() {
    const t = this.app.t;
    this.nodes = {};
    this.live = {};
    const block = (id, iconName, extra = '') => {
      const live = h('span.arch-live');
      this.live[id] = live;
      const node = h('button.arch-block' + extra, { type: 'button', 'data-arch': id, 'aria-pressed': 'false', onclick: () => this.select(id) },
        h('span.arch-block-head', null, icon(iconName, 14), h('span.arch-name', null, t('arch.' + id + '.title')), h('span.arch-role', null, t('arch.' + id + '.kind'))),
        h('span.arch-text', null, t('arch.' + id + '.text')),
        live);
      this.nodes[id] = node;
      return node;
    };
    const requires = () => h('div.arch-requires', { 'aria-hidden': 'true' }, h('span', null, t('arch.requires')));
    const stores = () => h('div.arch-requires', { 'aria-hidden': 'true' }, h('span', null, t('arch.stores')));
    const calls = () => h('div.arch-calls', null, inline(label('callable', t('arch.link.callable'))));
    const frame = (id, title, sub, kind, children) => {
      const node = h('section.arch-frame.arch-' + id, { 'data-arch': id },
        h('button.arch-frame-head', { type: 'button', onclick: () => this.select(id) }, title, h('span.arch-frame-sub', null, sub)),
        h('div.arch-kind', null, kind),
        children);
      this.nodes[id] = node;
      return node;
    };
    this.linksEl = svg('svg', { class: 'arch-links', 'aria-hidden': 'true' });
    this.labels = {};
    const inline = node => {
      node.classList.add('inline');
      return node;
    };
    const label = (id, text) => {
      const sub = h('span.arch-link-sub');
      const node = h('div.arch-link-label', { 'data-arch': id }, h('span.arch-link-text', null, text), sub);
      this.labels[id] = { node, text: node.firstChild, sub, fixed: text };
      this.nodes[id] = node;
      return node;
    };

    // the projects, one below the other; beside them the libraries of the connector with the DMN engine
    this.stackEl = h('div.arch-stack', null,
      block('portal', 'pointer', '.arch-optional'), calls(),
      block('demo', 'process'), requires(), block('connector', 'extension'), stores(), block('files', 'database'),
      block('editor', 'list'));
    this.diagram = h('div.arch-diagram', null,
      this.linksEl,
      frame('ivy',
        h('span.arch-frame-title', null, icon('process', 15), t('arch.ivy.title')),
        t('arch.ivy.sub'), t('arch.ivy.kind'),
        h('div.arch-ivy-body', null,
          this.stackEl,
          frame('kie',
            h('span.arch-frame-title', null, icon('code', 15), t('arch.kie.title'), h('code', null, t('arch.kie.name', { version: KIE }))),
            t('arch.kie.sub', { version: KIE }), t('arch.kie.kind'),
            h('div.arch-cells', null, block('engine', 'settings'))))),
      h('div.arch-outside.arch-top', null, block('browser', 'pointer', '.arch-small')),
      label('call', t('arch.link.call')), label('ui', t('arch.link.ui')));
    // the label of 'callable' was created above, in its row of the stack

    // the details of the selected block: a drawer on the right, beside the diagram
    this.detailsEl = h('aside.arch-details', { hidden: true, 'aria-label': t('arch.details.label') });
    // the stage clips the diagram while the camera moves it, so that it never slides over the title
    this.scrollEl = h('div.arch-scroll', null,
      h('div.arch-title', null, h('strong', null, t('arch.title')), h('span', null, t('arch.hint'))),
      h('div.arch-stage', null, this.diagram));
    this.mainEl = h('div.arch-main', null, this.scrollEl, this.detailsEl);
    clear(this.host).append(this.mainEl);
    if (this.observer) {
      this.observer.disconnect();
      this.observer.observe(this.diagram);
    }
    this.update();
    this.applyFocus();
    this.renderDetails();
    this.frameKey = '';
    this.layout();
  }

  /** The element of a block or of a link label, for the walkthrough. */
  node(id) {
    return this.nodes[id] || null;
  }

  /** Where the diagram ends on screen: notes of the walkthrough go below it, unless the camera frames a part of it. */
  bottom() {
    return this.diagram && !this.camera ? this.diagram.getBoundingClientRect().bottom : 0;
  }

  /**
   * Where a block or a link label lies in the diagram, as laid out: not moved by the camera.
   * @returns {{left:number, top:number, right:number, bottom:number, width:number, height:number}|null}
   */
  boxOf(id) {
    return this.boxOfNode(this.nodes[id]);
  }

  /** Where an element of the diagram lies, as laid out, see boxOf. */
  boxOfNode(node) {
    if (!node || node.hidden || !node.offsetWidth) return null;
    let left = 0;
    let top = 0;
    let el = node;
    while (el && el !== this.diagram) {
      left += el.offsetLeft;
      top += el.offsetTop;
      el = el.offsetParent;
    }
    if (el !== this.diagram) return null;
    const width = node.offsetWidth;
    const height = node.offsetHeight;
    // a link label stands centred on its point
    if (node.classList.contains('arch-link-label') && !node.classList.contains('inline')) {
      left -= width / 2;
      top -= height / 2;
    }
    return { left, top, right: left + width, bottom: top + height, width, height };
  }

  // ── the camera of a walkthrough ─────────────────────────────────────────────

  /**
   * While a note of a walkthrough is about a part of the diagram, the camera scales and moves the diagram so
   * that the part, with what is lit beside it, stands in the middle of one side of the tab, and the note has
   * the other side. A small tab, such as the tutorial inside the Portal, zooms out; a large one zooms in a bit.
   * Called for every frame the note is shown: it only moves when something changed.
   * @param {string|null} id  the block or link the note is about; null lets go
   * @param {{width:number, height:number}} [note]  the size of the note
   */
  frame(id, note = null) {
    if (!this.diagram) return;
    const ids = id && this.nodes[id] ? [...new Set([id, ...this.focusIds()])] : [];
    const view = this.scrollEl;
    const key = ids.length ? [ids.join(), note ? note.width + 'x' + note.height : '', view.clientWidth + 'x' + view.clientHeight].join('|') : '';
    if (key === this.frameKey) return;
    this.frameKey = key;
    this.camera = ids.length ? { ids, note } : null;
    this.applyCamera();
  }

  /**
   * What the camera frames, where it is on screen now (it follows the camera while it moves), and the side it
   * keeps free for the note.
   * @returns {{side: 'left'|'right', rect: {left:number, top:number, right:number, bottom:number}}|null}
   */
  framed() {
    const camera = this.camera;
    if (!camera || !camera.side) return null;
    const rects = camera.ids.map(id => this.nodes[id]).filter(node => node && !node.hidden).map(node => node.getBoundingClientRect());
    if (!rects.length) return null;
    return {
      side: camera.side,
      rect: {
        left: Math.min(...rects.map(r => r.left)), top: Math.min(...rects.map(r => r.top)),
        right: Math.max(...rects.map(r => r.right)), bottom: Math.max(...rects.map(r => r.bottom))
      }
    };
  }

  /** What the walkthrough lights: blocks, and both ends of a link that flows. */
  focusIds() {
    const focus = this.focus || {};
    const ids = [...(focus.lit || [])];
    (focus.flow || []).forEach(entry => {
      const link = LINKS.find(candidate => candidate.id === entry.replace(/[<>]$/, ''));
      if (link) ids.push(link.from, link.to);
    });
    return ids.filter(id => this.nodes[id]);
  }

  applyCamera() {
    if (!this.diagram) return;
    const camera = this.camera;
    const view = this.scrollEl;
    view.classList.toggle('framed', Boolean(camera));
    const boxes = camera ? camera.ids.map(id => this.boxOf(id)).filter(Boolean) : [];
    if (!boxes.length || !view.clientWidth) {
      this.diagram.style.transform = '';
      return;
    }
    view.scrollTop = 0;
    view.scrollLeft = 0;
    const box = {
      left: Math.min(...boxes.map(b => b.left)), top: Math.min(...boxes.map(b => b.top)),
      right: Math.max(...boxes.map(b => b.right)), bottom: Math.max(...boxes.map(b => b.bottom))
    };
    const width = box.right - box.left;
    const height = box.bottom - box.top;
    // the diagram as laid out, in the coordinates of the scroll area; the title above it stays
    const originX = this.diagram.offsetLeft - view.offsetLeft;
    const originY = this.diagram.offsetTop - view.offsetTop;
    const noteWidth = camera.note ? camera.note.width + FRAME_PAD : 0;
    const areaWidth = Math.max(120, view.clientWidth - noteWidth - FRAME_PAD * 2);
    const areaHeight = Math.max(120, view.clientHeight - originY - FRAME_PAD * 2);
    const scale = Math.max(ZOOM.min, Math.min(ZOOM.max, areaWidth / width, areaHeight / height));
    // a part on the right of the diagram stays on the right, and the note goes to its left
    const onRight = box.left + width / 2 > this.diagram.offsetWidth / 2;
    camera.side = onRight ? 'left' : 'right';
    const areaLeft = onRight ? view.clientWidth - FRAME_PAD - areaWidth : FRAME_PAD;
    // the middle of the part goes to the middle of its area; the area starts below the title
    const x = areaLeft + areaWidth / 2 - originX - scale * (box.left + width / 2);
    const y = FRAME_PAD + areaHeight / 2 - scale * (box.top + height / 2);
    this.diagram.style.transform = 'translate(' + Math.round(x) + 'px, ' + Math.round(y) + 'px) scale(' + scale.toFixed(3) + ')';
  }

  // ── links ───────────────────────────────────────────────────────────────────

  /** Draws the links between the blocks as they are laid out now. */
  layout() {
    if (!this.diagram || this.host.hidden) return;
    if (!this.host.clientWidth) return;
    // the details take room beside the diagram, or lie over it where there is too little room
    this.mainEl.classList.toggle('details-over', this.host.clientWidth < DETAILS_BESIDE);
    const width = this.scrollEl.clientWidth;
    // wide: the browser stands beside the page it opens; otherwise above the engine; narrow: one column, the
    // libraries of the connector below its projects
    const mode = width >= 1160 ? 'wide' : width >= 720 ? 'medium' : 'narrow';
    this.diagram.classList.toggle('wide', mode === 'wide');
    this.diagram.classList.toggle('narrow', mode === 'narrow');
    [['browser', 'editor']].forEach(([outside, partner]) => {
      const holder = this.nodes[outside].parentNode;
      holder.style.marginTop = '';
      if (mode !== 'wide') return;
      const p = this.boxOf(partner);
      if (p) holder.style.marginTop = Math.round(p.top + (p.height - this.nodes[outside].offsetHeight) / 2) + 'px';
    });
    // beside the projects, the DMN engine faces the connector, so that the call between them runs straight
    const kie = this.nodes.kie;
    kie.style.marginTop = '';
    if (mode !== 'narrow') {
      const connector = this.boxOf('connector');
      const engine = this.boxOf('engine');
      if (connector && engine) {
        kie.style.marginTop = Math.max(0, Math.round(connector.top + connector.height / 2 - (engine.top + engine.height / 2))) + 'px';
      }
    }
    // as laid out, whatever the camera does with the diagram
    const base = { width: this.diagram.offsetWidth, height: this.diagram.offsetHeight };
    const rectOf = id => this.boxOf(id) || { left: 0, top: 0, right: 0, bottom: 0, width: 0, height: 0 };
    this.linksEl.setAttribute('viewBox', '0 0 ' + Math.round(base.width) + ' ' + Math.round(base.height));
    while (this.linksEl.firstChild) this.linksEl.removeChild(this.linksEl.firstChild);
    this.paths = {};
    LINKS.forEach(link => {
      // The browser above the engine: its link ends at the frame, so that it crosses none of its
      // texts. In one column the call runs from the projects down to the libraries, at their left half.
      const edge = (frame, like, side) => {
        const y = side === 'top' ? frame.top : frame.bottom;
        return { left: like.left, right: like.right, width: like.width, top: y, bottom: y, height: 0 };
      };
      const half = r => ({ ...r, right: r.left + r.width / 2, width: r.width / 2 });
      let a = rectOf(link.from);
      let b = rectOf(link.to);
      if (mode !== 'wide' && link.id === 'ui') b = edge(rectOf('ivy'), a, 'top');
      if (mode === 'narrow' && link.id === 'call') {
        a = half(this.boxOfNode(this.stackEl) || a);
        b = half(rectOf('kie'));
      }
      const group = svg('g', { class: 'arch-link', 'data-link': link.id });
      const line = (points, cls, withHead) => {
        const g = svg('g', { class: 'arch-line ' + cls });
        g.append(svg('path', { d: pathOf(points), class: 'arch-wire' }));
        if (withHead) g.append(svg('path', { d: headOf(points), class: 'arch-head' }));
        group.append(g);
        return g;
      };
      if (link.side) {
        // down the left edge of the blocks in between, inside the frame
        const x = Math.min(a.left, b.left) - 7;
        const y1 = a.top + a.height / 2;
        const y2 = b.top + b.height / 2;
        this.linksEl.append(group);
        this.paths[link.id] = { group, out: line([[a.left, y1], [x, y1], [x, y2], [b.left, y2]], 'out', true) };
        return;
      }
      const there = route(a, b, link.both ? -6 : 0);
      const entry = { group, out: line(there.points, 'out', true) };
      if (link.both) entry.back = line(route(b, a, -6).points, 'back', true);
      this.linksEl.append(group);
      this.paths[link.id] = entry;
      const center = link.both ? route(a, b, 0).label : there.label;
      const node = this.labels[link.id].node;
      node.style.left = Math.round(center[0]) + 'px';
      node.style.top = Math.round(center[1]) + 'px';
    });
    this.applyFocus();
    this.applyCamera();
  }

  // ── what a walkthrough shows ────────────────────────────────────────────────

  /**
   * Lights blocks and lets links flow; everything else steps back.
   * @param {{ lit?: string[], flow?: string[], label?: Object }|null} focus
   *   flow: 'call>' (to the DMN engine), 'call<' (the answer), 'ui>', 'callable>'
   *   label: text for the label of a link while the focus lasts, e.g. { call: 'evaluate(dmn, input)' }
   */
  setFocus(focus) {
    this.focus = focus && (focus.lit || focus.flow) ? focus : null;
    this.applyFocus();
    // the end of a chapter, a reset: the whole diagram again
    if (!this.focus) this.frame(null);
  }

  applyFocus() {
    if (!this.diagram) return;
    const focus = this.focus;
    const lit = new Set((focus && focus.lit) || []);
    const flows = {};
    ((focus && focus.flow) || []).forEach(entry => {
      const id = entry.replace(/[<>]$/, '');
      flows[id] = flows[id] || {};
      flows[id][entry.endsWith('<') ? 'back' : 'out'] = true;
      lit.add(id);
    });
    this.diagram.classList.toggle('focus', Boolean(focus));
    Object.keys(this.nodes).forEach(id => {
      const node = this.nodes[id];
      const inside = node.classList.contains('arch-frame') && [...lit].some(other => other !== id && this.nodes[other] && node.contains(this.nodes[other]));
      node.classList.toggle('lit', lit.has(id));
      node.classList.toggle('lit-inside', inside);
    });
    Object.keys(this.paths).forEach(id => {
      const entry = this.paths[id];
      const flow = flows[id] || {};
      entry.group.classList.toggle('lit', lit.has(id));
      entry.out.classList.toggle('flow', Boolean(flow.out));
      if (entry.back) entry.back.classList.toggle('flow', Boolean(flow.back));
    });
    Object.keys(this.labels).forEach(id => {
      const text = focus && focus.label && focus.label[id];
      this.labels[id].text.textContent = text || this.labels[id].fixed;
      this.labels[id].node.classList.toggle('quoted', Boolean(text));
    });
  }

  // ── the current state ───────────────────────────────────────────────────────

  /** The last call of a Business Rule Task, or null after a reset. */
  setCall(call) {
    this.call = call;
    this.update();
  }

  update() {
    if (!this.diagram) return;
    const { app } = this;
    const t = app.t;
    const runtime = app.runtime;
    const yaml = parseYaml(app.variablesText);
    const settings = readSettings(yaml.errors.length ? {} : yaml.value || {});

    this.live.demo.textContent = app.dmnFiles.map(file => file.current.file + (file.generated ? ' ' + t('arch.live.generated') : app.dmnChanged(file) ? ' ' + t('arch.live.changed') : '')).join(', ');
    this.live.connector.textContent = t('arch.live.settings', { timeout: settings.timeout, autoDeploy: String(settings.autoDeploy) });
    const fromPortal = runtime.modelNames()
      .flatMap(name => runtime.versions(name).filter(version => version.source === 'PORTAL').map(version => ({ name, version })))
      .pop();
    this.live.portal.textContent = fromPortal ? t('arch.live.portal', { model: fromPortal.name, version: fromPortal.version.version }) : '';
    const names = runtime.modelNames();
    this.live.files.textContent = names.length
      ? names.map(name => {
        const active = runtime.active(name);
        const count = runtime.versions(name).length;
        return active
          ? t('arch.live.files.model', { model: name, version: active.version, source: active.source.toLowerCase(), count })
          : t('arch.live.files.inactive', { model: name, count });
      }).join(' · ')
      : t('arch.live.files.empty');
    const call = this.call;
    let last = '';
    let failed = false;
    if (call && call.status === 'failed') {
      last = t('arch.live.call.failed', { code: call.errorCode });
      failed = true;
    } else if (call && call.results !== undefined) {
      const names = Object.keys(call.results);
      // one or two results by their value; a whole model by the number of its results, so that the block stays small
      const result = names.length <= 2 ? names.map(name => name + ' = ' + compact(call.results[name])).join(', ') : t('arch.live.results', { count: names.length });
      last = t('arch.live.call.ok', { result, version: call.version });
    }
    const decided = call && call.rule ? t('arch.live.rule', { n: call.rule.index + 1, decision: call.decision || call.model })
      : call && (call.rules || []).length ? t('arch.live.model', { model: call.model, count: call.rules.length }) : '';
    this.live.engine.textContent = [last, decided].filter(Boolean).join('\n');
    this.live.engine.classList.toggle('bad', failed);
    // the client of the connector gives up on a call after RuleEngine.TimeoutSeconds
    this.labels.call.sub.textContent = t('arch.live.timeout', { timeout: settings.timeout });
  }

  // ── details of a block ──────────────────────────────────────────────────────

  /** A click on a block: shows its details, or closes them when they are shown already. */
  select(id) {
    if (this.app.mode === 'tour') return; // the walkthrough has the room of the tab to itself
    this.show(this.selection === id ? null : id);
  }

  /** Closes the details; the focus goes back to the block they were about. */
  close() {
    const block = this.selection && this.nodes[this.selection];
    const focused = this.detailsEl && this.detailsEl.contains(this.host.getRootNode().activeElement);
    this.show(null);
    if (focused && block) (block.querySelector('.arch-frame-head') || block).focus();
  }

  /** Shows the details of a block or a frame in the drawer on the right; null closes it. */
  show(id) {
    const opened = Boolean(this.selection) !== Boolean(id);
    this.selection = id && this.nodes[id] ? id : null;
    this.renderDetails();
    if (!opened) return;
    this.layout(); // the drawer took room from the diagram, or gave it back
    if (this.selection) this.nodes[this.selection].scrollIntoView({ block: 'nearest', inline: 'nearest' });
  }

  renderDetails() {
    if (!this.detailsEl) return;
    const t = this.app.t;
    const id = this.selection;
    Object.keys(this.nodes).forEach(other => {
      const node = this.nodes[other];
      node.classList.toggle('selected', other === id);
      if (node.hasAttribute('aria-pressed')) node.setAttribute('aria-pressed', String(other === id));
    });
    this.mainEl.classList.toggle('with-details', Boolean(id));
    this.detailsEl.hidden = !id;
    clear(this.detailsEl);
    if (!id) return;
    const frame = FRAMES.includes(id);
    const code = text => String(text).split('`').map((part, i) => (i % 2 ? h('code', null, part) : part));
    const closeButton = h('button.icon-btn.arch-details-close', {
      type: 'button', title: t('arch.details.close'), 'aria-label': t('arch.details.close'), onclick: () => this.close()
    }, icon('close', 14));
    this.detailsEl.append(
      h('div.arch-details-head', null,
        h('h4', null, t('arch.' + id + '.title')),
        frame ? null : h('span.arch-role', null, t('arch.' + id + '.kind')),
        closeButton),
      h('p.arch-details-text', null, frame ? t('arch.' + id + '.sub', { version: KIE }) : t('arch.' + id + '.text')),
      h('div.arch-kind', null, t('arch.details.label')),
      h('ul', null, t('arch.' + id + '.details').split('|').filter(Boolean).map(item => h('li', null, code(item)))));
  }

  dispose() {
    if (this.observer) this.observer.disconnect();
    this.host.removeEventListener('click', this.onClick);
    this.host.removeEventListener('keydown', this.onKey);
  }
}
