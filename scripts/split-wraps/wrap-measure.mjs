// The rules wrap-check.mjs runs inside the page. `measure` is sent to the browser as source, so it
// must not use anything from outside its own body. Every length is in CSS pixels, and every line is
// counted from Range.getClientRects(): what the browser drew, not what a style should give.
export const CHECKS = {
  'label-wrap': 'A button, tab, chip, badge or menu label on more than one line',
  'short-wrap': 'A short heading, name or label (up to 28 characters) on more than one line',
  'three-lines': 'A heading, name or label on three or more lines',
  orphan: 'One short word alone on the last line',
  'unit-split': 'A number and its unit, or a day and its month, on different lines',
  'mid-word': 'A word broken in the middle',
  'row-orphan': 'One item of a row alone on a new row',
  uneven: 'Side-by-side buttons of different heights',
  clip: 'Text cut off or shortened with …',
  'control-cut': 'A button or field cut off by the edge of its card or the screen',
  'field-clip': 'A field, select or placeholder too narrow for its text',
  overlap: 'Text over other text or over a control',
  'chart-overlap': 'A chart label over the chart’s own line or dots',
  outside: 'Text outside its card',
  'page-scroll': 'The page or a dialog scrolls sideways',
  touch: 'A touch target under 44 x 44 (only with --touch)',
};

/** Runs in the page; returns [{ check, selector, text, note, typed, rect }]. */
export function measure({ allow = [], touch = false, mark = null }) {
  const found = [];
  const width = document.documentElement.clientWidth;
  const styles = new Map();
  const css = (el) => {
    if (!styles.has(el)) styles.set(el, getComputedStyle(el));
    return styles.get(el);
  };
  const clean = (text) => text.replace(/\s+/g, ' ').trim();

  // ---- What to look at: the dialog, sheet or menu on top, else the whole page.
  const dialogs = [...document.querySelectorAll('dialog[open]')];
  const sheet = [...document.querySelectorAll('.live-workout-sheet')].find((el) =>
    el.checkVisibility({ visibilityProperty: true, opacityProperty: true }),
  );
  const root = dialogs.at(-1) ?? sheet ?? document.body;

  const hidden = new Map();
  /** Not drawn, or drawn for screen readers only. */
  const isHidden = (el) => {
    if (!el || el === document.documentElement) return false;
    if (hidden.has(el)) return hidden.get(el);
    const style = css(el);
    const box = el.getBoundingClientRect();
    const tiny =
      style.position === 'absolute' && box.width <= 2 && box.height <= 2 && style.overflow !== 'visible';
    const answer =
      style.display === 'none' ||
      style.visibility === 'hidden' ||
      Number(style.opacity) < 0.05 ||
      tiny ||
      style.clipPath === 'inset(50%)' ||
      el.hasAttribute('inert') ||
      (el.tagName === 'DETAILS' ? false : isHidden(el.parentElement));
    hidden.set(el, answer);
    return answer;
  };
  const visible = (el) =>
    !isHidden(el) && el.checkVisibility({ visibilityProperty: true, opacityProperty: true });

  const STATE = /^(is-|has-|active$|open$|selected$|css-|_)/;
  const name = (el) => {
    const classes = [...el.classList].filter((item) => !STATE.test(item)).slice(0, 2);
    return el.tagName.toLowerCase() + classes.map((item) => `.${item}`).join('');
  };
  /** Enough of the path to find the style, without positions so list rows share one name. */
  const selectorOf = (el) => {
    const path = [name(el)];
    let at = el.parentElement;
    while (at && at !== document.body && path.length < 3) {
      if (at.classList.length || path.length === 1) path.unshift(name(at));
      at = at.parentElement;
    }
    return path.join(' > ');
  };
  const classesOf = (el, depth) => {
    let text = '';
    for (let at = el, i = 0; at && i < depth; at = at.parentElement, i += 1)
      text += ` ${at.getAttribute('class') ?? ''}`;
    return text;
  };
  const allowed = (check, selector, text) =>
    allow.some(
      (rule) =>
        (!rule.check || rule.check.includes(check)) &&
        (!rule.selector || selector.includes(rule.selector)) &&
        (!rule.text || new RegExp(rule.text).test(text)),
    );
  const report = (check, el, text, note = '', rect = el.getBoundingClientRect()) => {
    const selector = selectorOf(el);
    const short = clean(text).slice(0, 110);
    if (allowed(check, selector, short)) return;
    if (mark && mark.check === check && mark.selector === selector && mark.text === short) {
      if (!document.querySelector('[data-wrap-mark]')) el.setAttribute('data-wrap-mark', '');
    }
    found.push({
      check,
      selector,
      text: short,
      note,
      rect: [rect.left, rect.top, rect.width, rect.height].map(Math.round),
    });
  };

  // ---- Text blocks: the words that flow together, with the lines they were drawn on.
  const blocks = [];
  const byParent = new Map();
  const isInline = (el) => css(el).display === 'inline' || css(el).display === 'contents';
  const walker = document.createTreeWalker(root, NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT);
  const svgText = [];
  let breaks = 0;
  for (let node = walker.nextNode(); node; node = walker.nextNode()) {
    if (node.nodeType === Node.ELEMENT_NODE) {
      if (node.tagName === 'BR') breaks += 1;
      continue;
    }
    if (!node.data.trim()) continue;
    const parent = node.parentElement;
    if (!parent || /^(SCRIPT|STYLE|OPTION|TITLE|NOSCRIPT|TEXTAREA)$/i.test(parent.tagName)) continue;
    if (!visible(parent)) continue;
    if (parent.closest('svg')) {
      const el = parent.closest('text');
      if (el && !svgText.includes(el)) svgText.push(el);
      continue;
    }
    let box = parent;
    while (box.parentElement && isInline(box)) box = box.parentElement;
    const flex = /flex|grid/.test(css(box).display);
    // Loose text in a flex box is its own item; <br> starts a new block on purpose.
    const key = flex ? node : box;
    let list = byParent.get(key);
    if (!list) byParent.set(key, (list = new Map()));
    if (!list.has(breaks)) {
      const block = { el: flex && parent !== box ? parent : box, nodes: [] };
      list.set(breaks, block);
      blocks.push(block);
    }
    list.get(breaks).nodes.push(node);
  }

  const range = document.createRange();
  /** Joins rects into lines: a rect belongs to a line when its middle falls inside it. */
  const intoLines = (rects) => {
    const lines = [];
    for (const rect of rects) {
      if (rect.width < 0.5 || rect.height < 1) continue;
      const middle = (rect.top + rect.bottom) / 2;
      const line = lines.find((item) => middle > item.top + 1 && middle < item.bottom - 1);
      if (line) {
        line.left = Math.min(line.left, rect.left);
        line.right = Math.max(line.right, rect.right);
        line.top = Math.min(line.top, rect.top);
        line.bottom = Math.max(line.bottom, rect.bottom);
      } else lines.push({ left: rect.left, right: rect.right, top: rect.top, bottom: rect.bottom });
    }
    return lines.sort((a, b) => a.top - b.top);
  };
  const lineIndex = (lines, rect) => {
    const middle = (rect.top + rect.bottom) / 2;
    return lines.findIndex((line) => middle > line.top && middle < line.bottom);
  };

  const fragments = [];
  for (const block of blocks) {
    block.text = clean(block.nodes.map((node) => node.data).join(''));
    const rects = [];
    for (const node of block.nodes) {
      range.selectNodeContents(node);
      for (const rect of range.getClientRects()) rects.push(rect);
    }
    block.lines = intoLines(rects);
    if (block.lines.length < 2) continue;
    // Words, joined across inline elements: "12" <b>kg</b> without a space is one word.
    block.words = [];
    let glued = false;
    for (const node of block.nodes) {
      const pattern = /\S+/g;
      if (/^\s/.test(node.data)) glued = false;
      for (let hit = pattern.exec(node.data); hit; hit = pattern.exec(node.data)) {
        range.setStart(node, hit.index);
        range.setEnd(node, hit.index + hit[0].length);
        const drawn = [...range.getClientRects()].filter((rect) => rect.width > 0.5);
        if (!drawn.length) continue;
        const word = {
          text: hit[0],
          line: lineIndex(block.lines, drawn[0]),
          last: lineIndex(block.lines, drawn.at(-1)),
        };
        const before = block.words.at(-1);
        if (glued && hit.index === 0 && before && before.last === word.line) before.text += word.text;
        else block.words.push(word);
      }
      glued = !/\s$/.test(node.data);
    }
  }

  // ---- Wrapping.
  const CONTROL =
    'button,summary,[role=button],[role=tab],[role=menuitem],[role=menuitemradio],[role=option],[role=radio],[role=switch],a.button,label:has(input[type=radio],input[type=checkbox])';
  const PILL = /(^|[\s_-])(chip|pill|badge|tag|segment|segmented|tab)s?($|[\s_-])/i;
  const PROSE = /hint|help|description|copy|message|note|prose|explain|caption|empty|error|intro|lead\b/i;
  const UNIT =
    '(?:kg|lbs?|km|mi|miles?|m|min|mins|minutes?|hrs?|h|hours?|s|sec|seconds?|%|reps?|sets?|cm|in|kcal|bpm|days?|weeks?|wks?|months?|years?|workouts?|sessions?|tonnes?|t|PRs?|BW|friends?|comments?|exercises?|of|/|×|x)';
  const MONTH = '(?:Jan|Feb|Mar|Apr|May|Jun|Jul|Aug|Sep|Oct|Nov|Dec)[a-z]*';
  const numberEnd = /^[(~≈+−-]?\d[\d,.:]*$/;
  const unitStart = new RegExp(`^${UNIT}[),.;:·]*$`, 'i');
  const isMonth = new RegExp(`^${MONTH}[,.]?$`);
  const isDay = /^\d{1,2}(st|nd|rd|th)?,?$/;

  const labelsIn = new Map();
  for (const block of blocks) {
    const control = block.el.closest(CONTROL);
    if (control && root.contains(control))
      labelsIn.set(control, (labelsIn.get(control) ?? 0) + 1);
    block.control = control;
  }
  const multiLine = new Set();
  for (const block of blocks) {
    const { el, text, lines, words, control } = block;
    if (lines.length < 2 || !words?.length || !/[\p{L}\p{N}]/u.test(text)) continue;
    if (control) multiLine.add(control);
    const rect = {
      left: Math.min(...lines.map((line) => line.left)),
      top: lines[0].top,
      width: Math.max(...lines.map((line) => line.right)) - Math.min(...lines.map((line) => line.left)),
      height: lines.at(-1).bottom - lines[0].top,
    };
    const classes = classesOf(el, 1);
    const pill = PILL.test(classesOf(el, 2)) && text.length <= 40;
    const prose =
      (/^(P|LI|DD|BLOCKQUOTE)$/.test(el.tagName) || PROSE.test(classes)) &&
      !/^H\d$/.test(el.tagName) &&
      text.length > 40;
    const strong = /^H\d$/.test(el.tagName) || Number(css(el).fontWeight) >= 600;
    const last = words.filter((word) => word.last === lines.length - 1);
    const tail = last.map((word) => word.text).join(' ');
    const lastLine = lines.at(-1);
    const orphan =
      last.length === 1 &&
      last[0].line === last[0].last &&
      (tail.length <= 6 || (lastLine.right - lastLine.left < rect.width * 0.25 && tail.length <= 10));
    const note = `${lines.length} lines`;

    const split = words.findIndex(
      (word, i) =>
        i > 0 &&
        word.line > words[i - 1].last &&
        ((numberEnd.test(words[i - 1].text) && unitStart.test(word.text)) ||
          (isMonth.test(words[i - 1].text) && isDay.test(word.text)) ||
          (isDay.test(words[i - 1].text) && isMonth.test(word.text))),
    );
    if (split > 0)
      report('unit-split', el, text, `“${words[split - 1].text}” / “${words[split].text}”`, rect);
    const broken = words.find(
      (word) => word.last > word.line && !/[-–—/]/.test(word.text) && word.text.length > 1,
    );
    if (broken) report('mid-word', el, text, `“${broken.text.slice(0, 50)}”`, rect);

    if (control && !prose && text.length <= 40 && (labelsIn.get(control) === 1 || /^\S+ \S+$/.test(text)))
      report('label-wrap', el, text, note, rect);
    else if (pill) report('label-wrap', el, text, note, rect);
    else if (lines.length >= 3 && text.length <= 130 && !prose && (strong || control))
      report('three-lines', el, text, note, rect);
    else if (orphan && split < 1 && text.length <= 90 && !(prose && text.length > 60) && !/\w \w.{30,}[.!?]$/.test(text))
      report('orphan', el, text, `“${tail}” alone, ${note}`, rect);
    else if (text.length <= 28 && !prose) report('short-wrap', el, text, note, rect);
  }

  // ---- Rows that drop one item, and buttons of different heights.
  const inFlow = (el) =>
    [...el.children].filter((child) => {
      const style = css(child);
      if (/absolute|fixed/.test(style.position) || style.display === 'none') return false;
      if (isHidden(child)) return false;
      const box = child.getBoundingClientRect();
      return box.width > 4 && box.height > 4;
    });
  const boxes = document.createTreeWalker(root, NodeFilter.SHOW_ELEMENT, (el) =>
    el.tagName === 'svg' ? NodeFilter.FILTER_REJECT : NodeFilter.FILTER_ACCEPT,
  );
  for (let el = root; el; el = boxes.nextNode()) {
    if (el.childElementCount < 2) continue;
    const { display, flexWrap, flexDirection } = css(el);
    const wraps = /flex/.test(display) && flexWrap !== 'nowrap' && !/column/.test(flexDirection);
    const grid = /grid/.test(display);
    const row = /flex/.test(display) && !/column/.test(flexDirection);
    if ((!wraps && !grid && !row) || !visible(el)) continue;
    const children = inFlow(el);
    if (children.length < 2) continue;
    const items = children.map((child) => ({ child, box: child.getBoundingClientRect() }));
    const rows = [];
    for (const item of items) {
      const middle = (item.box.top + item.box.bottom) / 2;
      const line = rows.find((entry) => middle > entry.top && middle < entry.bottom);
      if (line) {
        line.items.push(item);
        line.top = Math.min(line.top, item.box.top);
        line.bottom = Math.max(line.bottom, item.box.bottom);
      } else rows.push({ top: item.box.top, bottom: item.box.bottom, items: [item] });
    }
    const box = el.getBoundingClientRect();
    if ((wraps || grid) && rows.length > 1) {
      const alone = rows.at(-1).items;
      const before = rows.at(-2).items;
      const label = clean(alone[0].child.innerText ?? '') || alone[0].child.getAttribute('aria-label') || '';
      const buttons = children.every((child) => child.matches('button,a,label,summary'));
      // An odd number of items in two columns has to end this way.
      const pairs = grid && Math.max(...rows.map((entry) => entry.items.length)) < 3;
      if (
        alone.length === 1 &&
        !pairs &&
        label &&
        alone[0].box.width < box.width * 0.7 &&
        (before.length > 1 ? children.length > 2 : wraps && buttons)
      )
        report('row-orphan', alone[0].child, label, `${children.length} items, last one alone`);
    }
    for (const line of rows) {
      const buttons = line.items.filter(({ child }) => child.matches('button,a.button,summary') && clean(child.innerText ?? '').length > 1);
      if (buttons.length < 2) continue;
      const heights = buttons.map((item) => item.box.height);
      const wrapped = buttons.find((item) => multiLine.has(item.child));
      if (Math.max(...heights) - Math.min(...heights) > 3 && wrapped)
        report(
          'uneven',
          wrapped.child,
          buttons.map((item) => clean(item.child.innerText ?? '')).join(' | '),
          heights.map(Math.round).join(' / '),
        );
    }
  }

  // ---- Cut-off text.
  const TYPED =
    /Maximiliana|Featherstone|Pneumono|Contralateral|Neutral Grip, Paused|mobility, conditioning|Posterior chain|Seat height|descriptive strength/;
  const scrolls = (value) => value === 'auto' || value === 'scroll';
  const clipsAll = (value) => value === 'hidden' || value === 'clip';
  const cut = new Set();
  for (const block of blocks) {
    const { el, text, lines } = block;
    if (!lines.length) continue;
    const left = Math.min(...lines.map((line) => line.left));
    const right = Math.max(...lines.map((line) => line.right));
    let rolls = false; // Inside a list that scrolls up and down, a row cut at the bottom is only not scrolled to yet.
    for (let at = el, i = 0; at && at !== root.parentElement && i < 8; at = at.parentElement, i += 1) {
      const style = css(at);
      if (scrolls(style.overflowX) && at.scrollWidth > at.clientWidth + 1) break;
      if (scrolls(style.overflowY)) rolls = true;
      const x = clipsAll(style.overflowX);
      const y = clipsAll(style.overflowY) && !rolls;
      if (!x && !y) {
        if (/fixed/.test(style.position)) break;
        continue;
      }
      const box = at.getBoundingClientRect();
      const clamp = style.webkitLineClamp !== 'none' && style.webkitLineClamp !== '';
      if (clamp && at.scrollHeight > at.clientHeight + 2) {
        report('clip', el, text, `cut after ${style.webkitLineClamp} lines`);
        cut.add(block);
        break;
      }
      if (x && right > left && (right - box.right > 1.5 || box.left - left > 1.5)) {
        const shown = Math.max(0, Math.min(right, box.right) - Math.max(left, box.left));
        if (shown < 4) break; // A slide or drawer that is off to the side.
        const dots = [...(at === el ? [at] : [at, el])].some((item) => css(item).textOverflow === 'ellipsis');
        report('clip', el, text, `${dots ? '…' : 'cut'}, ${Math.round((shown / (right - left)) * 100)}% shown`);
        cut.add(block);
        break;
      }
      // The letters fit but an icon after them does not, so the end still turns into “…”.
      if (x && at === el && style.textOverflow === 'ellipsis' && at.scrollWidth > at.clientWidth) {
        report('clip', el, text, '…, because what follows the text does not fit');
        cut.add(block);
        break;
      }
      if (y && !scrolls(style.overflowY) && !clamp) {
        const under = lines.at(-1);
        const height = under.bottom - under.top;
        if (under.bottom - box.bottom > height * 0.4 && lines[0].top < box.bottom - 2) {
          if (under.top < box.bottom - 2 || lines.length > 1) {
            report('clip', el, text, 'cut at the bottom');
            cut.add(block);
          }
          break;
        }
      }
    }
  }
  // Controls count too: an icon button has no text to miss. Strips that scroll are left alone.
  for (const el of root.querySelectorAll('button,summary,select,input')) {
    if (/checkbox|radio|file|hidden|range/.test(el.type ?? '') || !visible(el)) continue;
    const box = el.getBoundingClientRect();
    if (box.width < 8 || box.height < 8) continue;
    for (let at = el.parentElement; at; at = at.parentElement) {
      const style = css(at);
      if (scrolls(style.overflowX) && at.scrollWidth > at.clientWidth + 1) break;
      const edge = at === document.documentElement ? { left: 0, right: width } : clipsAll(style.overflowX) ? at.getBoundingClientRect() : null;
      if (edge) {
        const lost = Math.max(box.right - edge.right, edge.left - box.left);
        const shown = Math.min(box.right, edge.right) - Math.max(box.left, edge.left);
        if (lost > 5 && shown > 0) {
          report('control-cut', el, el.getAttribute('aria-label') ?? el.innerText ?? '', `${Math.round(lost)} of ${Math.round(box.width)} px cut off`);
          break;
        }
        if (lost > 5) break; // Wholly off to the side: a drawer or the next slide.
      }
      if (/fixed/.test(style.position)) break;
    }
  }
  const pen = document.createElement('canvas').getContext('2d');
  for (const field of root.querySelectorAll('select,input,textarea')) {
    if (!visible(field)) continue;
    if (field.type && /checkbox|radio|range|file|color|date|time|hidden/.test(field.type)) continue;
    const style = css(field);
    const value =
      field.tagName === 'SELECT'
        ? (field.selectedOptions[0]?.label ?? '')
        : field.value || field.placeholder;
    if (!value || field.tagName === 'TEXTAREA') continue;
    pen.font = `${style.fontStyle} ${style.fontWeight} ${style.fontSize} ${style.fontFamily}`;
    const room =
      field.clientWidth -
      parseFloat(style.paddingLeft) -
      parseFloat(style.paddingRight) -
      (field.tagName === 'SELECT' && style.appearance !== 'none' ? 16 : 0);
    const needs = pen.measureText(value).width + (parseFloat(style.letterSpacing) || 0) * value.length;
    if (field.clientWidth > 8 && needs > room + 2)
      report('field-clip', field, value, `needs ${Math.round(needs)}, has ${Math.round(room)}`);
  }

  // ---- Text over text, over controls, outside cards, off the page.
  const layerOf = new Map();
  /** The fixed, sticky or popover box an element moves with: only text in one layer can collide. */
  const layer = (el) => {
    if (!el || el === root || el === document.documentElement) return root;
    if (layerOf.has(el)) return layerOf.get(el);
    const style = css(el);
    const own =
      /fixed|sticky/.test(style.position) ||
      /menu|popover|tooltip|coach|toast/i.test(el.getAttribute('class') ?? '') ||
      el.getAttribute('role') === 'menu';
    const answer = own ? el : layer(el.parentElement);
    layerOf.set(el, answer);
    return answer;
  };
  const clipBox = (el) => {
    const box = { left: -Infinity, right: Infinity, top: -Infinity, bottom: Infinity };
    for (let at = el; at && at !== root.parentElement; at = at.parentElement) {
      const style = css(at);
      if (style.overflowX === 'visible' && style.overflowY === 'visible') continue;
      const own = at.getBoundingClientRect();
      if (style.overflowX !== 'visible') {
        box.left = Math.max(box.left, own.left);
        box.right = Math.min(box.right, own.right);
      }
      if (style.overflowY !== 'visible' && !(at === root || scrolls(style.overflowY))) {
        box.top = Math.max(box.top, own.top);
        box.bottom = Math.min(box.bottom, own.bottom);
      }
    }
    return box;
  };
  const addFragment = (el, text, line, owner) => {
    const box = clipBox(el);
    // Glyphs fill about the middle 70% of a line's box.
    const inset = (line.bottom - line.top) * 0.16;
    const rect = {
      left: Math.max(line.left, box.left),
      right: Math.min(line.right, box.right),
      top: Math.max(line.top + inset, box.top),
      bottom: Math.min(line.bottom - inset, box.bottom),
    };
    if (rect.right - rect.left > 2 && rect.bottom - rect.top > 2)
      fragments.push({ el, text, rect, owner, layer: layer(el) });
  };
  for (const block of blocks)
    for (const line of block.lines) addFragment(block.el, block.text, line, block);
  for (const el of svgText) {
    const box = el.getBoundingClientRect();
    if (box.width > 1) addFragment(el, clean(el.textContent), box, el);
  }
  /** Both are really painted at that spot (nothing solid between them). */
  const bothDrawn = (a, b, x, y) => {
    const point = { x, y };
    const places = [];
    if (y < 0 || y > innerHeight || x < 0 || x > innerWidth) {
      for (let at = a.parentElement; at; at = at.parentElement) places.push([at, at.scrollLeft, at.scrollTop]);
      const from = a.getBoundingClientRect();
      a.scrollIntoView({ block: 'center', inline: 'nearest', behavior: 'instant' });
      const to = a.getBoundingClientRect();
      point.x += to.left - from.left;
      point.y += to.top - from.top;
    }
    const stack = document.elementsFromPoint(point.x, point.y);
    // Back to where it was: every other box here was measured before the scroll.
    for (const [at, left, top] of places)
      if (at.scrollLeft !== left || at.scrollTop !== top) at.scrollTo({ left, top, behavior: 'instant' });
    let answer = true;
    if (stack.length) {
      // The element itself must be under the point: its card alone is there even when a list has scrolled it away.
      const at = (part) => {
        const own = stack.findIndex((el) => el === part || part.contains(el));
        return own < 0 && css(part).pointerEvents === 'none' ? stack.findIndex((el) => el.contains(part)) : own;
      };
      const [first, second] = [at(a), at(b)];
      if (first < 0 || second < 0) answer = false;
      else
        for (const el of stack.slice(0, Math.max(first, second))) {
          if (el.contains(a) && el.contains(b)) break;
          const colour = getComputedStyle(el).backgroundColor;
          const alpha = colour.startsWith('rgba') ? Number(colour.split(',')[3].replace(')', '')) : 1;
          const inA = el === a || a.contains(el) || el.contains(a);
          const inB = el === b || b.contains(el) || el.contains(b);
          if (colour !== 'transparent' && alpha > 0.9 && !(inA && inB) && (inA || inB)) answer = false;
          if (!inA && !inB && alpha > 0.9 && colour !== 'transparent') answer = false;
        }
    }
    return answer;
  };
  fragments.sort((a, b) => a.rect.top - b.rect.top);
  const crossed = new Set();
  for (let i = 0; i < fragments.length; i += 1) {
    const a = fragments[i];
    for (let j = i + 1; j < fragments.length; j += 1) {
      const b = fragments[j];
      if (b.rect.top >= a.rect.bottom) break;
      if (a.owner === b.owner || a.layer !== b.layer) continue;
      const across = Math.min(a.rect.right, b.rect.right) - Math.max(a.rect.left, b.rect.left);
      const down = Math.min(a.rect.bottom, b.rect.bottom) - Math.max(a.rect.top, b.rect.top);
      if (across < 2 || down < 2.5) continue;
      const key = `${a.text}|${b.text}`;
      if (crossed.has(key)) continue;
      const x = Math.max(a.rect.left, b.rect.left) + across / 2;
      const y = Math.max(a.rect.top, b.rect.top) + down / 2;
      if (!bothDrawn(a.el, b.el, x, y)) continue;
      crossed.add(key);
      report('overlap', a.el, a.text, `over “${b.text.slice(0, 40)}” by ${Math.round(across)} x ${Math.round(down)}`);
    }
  }
  const solid = [...root.querySelectorAll('button,summary,select,input,img,video')].filter(
    (el) => visible(el) && !/checkbox|radio|file/.test(el.type ?? ''),
  );
  const solidBoxes = solid.map((el) => ({ el, box: el.getBoundingClientRect(), layer: layer(el) }));
  for (const piece of fragments) {
    for (const { el, box, layer: own } of solidBoxes) {
      if (own !== piece.layer || el.contains(piece.el) || piece.el.contains(el)) continue;
      const across = Math.min(piece.rect.right, box.right) - Math.max(piece.rect.left, box.left);
      const down = Math.min(piece.rect.bottom, box.bottom) - Math.max(piece.rect.top, box.top);
      if (across < 3 || down < 4) continue;
      // A control laid over a whole row, or a photo behind a caption, is a pattern, not a collision.
      if (box.left <= piece.rect.left + 1 && box.right >= piece.rect.right - 1) continue;
      const key = `${piece.text}|${selectorOf(el)}`;
      if (crossed.has(key)) continue;
      const x = Math.max(piece.rect.left, box.left) + across / 2;
      const y = Math.max(piece.rect.top, box.top) + down / 2;
      if (!bothDrawn(piece.el, el, x, y)) continue;
      crossed.add(key);
      report(
        'overlap',
        piece.el,
        piece.text,
        `over ${name(el)} “${clean(el.getAttribute('aria-label') ?? el.innerText ?? '').slice(0, 30)}” by ${Math.round(across)} px`,
      );
    }
  }

  const isCard = (el) => {
    const style = css(el);
    if (parseFloat(style.borderTopLeftRadius) < 4) return false;
    const filled = style.backgroundColor !== 'rgba(0, 0, 0, 0)' && style.backgroundColor !== 'transparent';
    return filled || parseFloat(style.borderTopWidth) > 0 || style.boxShadow !== 'none';
  };
  for (const block of blocks) {
    if (!block.lines.length || cut.has(block)) continue;
    const left = Math.min(...block.lines.map((line) => line.left));
    const right = Math.max(...block.lines.map((line) => line.right));
    const bottom = block.lines.at(-1).bottom - (block.lines[0].bottom - block.lines[0].top) * 0.2;
    let clipped = false;
    let card = null;
    for (let at = block.el; at && at !== root; at = at.parentElement) {
      if (isCard(at)) {
        card = at;
        break;
      }
      if (css(at).overflowX !== 'visible') clipped = true;
    }
    if (!clipped && card) {
      const box = card.getBoundingClientRect();
      const over = Math.max(right - box.right, box.left - left, bottom - box.bottom);
      if (over > 1.5 && right > box.left && left < box.right)
        report('outside', block.el, block.text, `${Math.round(over)} px outside ${name(card)}`);
    }
    if (!clipped && (right > width + 1 || left < -1) && right > 0 && left < width) {
      const box = clipBox(block.el);
      if (Math.min(right, box.right) > width + 1 || Math.max(left, box.left) < -1)
        report('outside', block.el, block.text, `${Math.round(Math.max(right - width, -left))} px off the screen`);
    }
  }
  for (const el of svgText) {
    const svg = el.ownerSVGElement;
    const box = el.getBoundingClientRect();
    const frame = svg.getBoundingClientRect();
    const over = Math.max(box.right - frame.right, frame.left - box.left);
    if (over > 1.5 && box.width) {
      const lost = css(svg).overflow !== 'visible';
      report(lost ? 'clip' : 'outside', el, el.textContent, `${Math.round(over)} px past the chart’s edge`);
    }
  }

  // ---- Chart labels over the chart's own data.
  for (const svg of new Set(svgText.map((el) => el.ownerSVGElement))) {
    const shapes = [...svg.querySelectorAll('path,polyline,line,circle')].filter((el) => {
      const style = css(el);
      if (/grid|axis|guide|tick|hit|cursor|leader/i.test(classesOf(el, 2))) return false;
      return (style.stroke !== 'none' || el.tagName === 'circle') && Number(style.opacity) > 0.15;
    });
    const points = [];
    for (const shape of shapes) {
      const matrix = shape.getScreenCTM();
      if (!matrix) continue;
      if (shape.tagName === 'circle') {
        const box = shape.getBoundingClientRect();
        if (box.width && box.width < 24)
          points.push({ shape, r: box.width / 2, x: box.left + box.width / 2, y: box.top + box.height / 2 });
        continue;
      }
      const length = shape.getTotalLength();
      const steps = Math.min(240, Math.max(2, Math.round((length * Math.abs(matrix.a)) / 4)));
      const ends = shape.tagName === 'line' ? shape.getBoundingClientRect() : null;
      if (ends && (ends.height < 1 || ends.width < 1) && !/goal|target|average/i.test(classesOf(shape, 1))) continue;
      const r = (parseFloat(css(shape).strokeWidth) || 0) / 2; // Half the stroke: ink, not just the centre line.
      for (let i = 0; i <= steps; i += 1) {
        const at = shape.getPointAtLength((length * i) / steps).matrixTransform(matrix);
        points.push({ shape, r, x: at.x, y: at.y });
      }
    }
    for (const el of svgText.filter((item) => item.ownerSVGElement === svg)) {
      const box = el.getBoundingClientRect();
      const inset = box.height * 0.2;
      const hits = points.filter(
        (at) => at.x + at.r > box.left && at.x - at.r < box.right && at.y + at.r > box.top + inset && at.y - at.r < box.bottom - inset,
      );
      if (hits.length) report('chart-overlap', el, el.textContent, `${name(hits[0].shape)} runs through it`);
    }
  }

  // ---- Sideways scroll.
  const page = document.scrollingElement;
  if (page.scrollWidth > width + 1) {
    const wide = [...document.body.querySelectorAll('*')]
      .filter((el) => visible(el) && el.getBoundingClientRect().right > width + 1)
      .filter((el) => clipBox(el.parentElement).right > width + 1)
      .at(-1);
    report('page-scroll', wide ?? document.body, clean(wide?.innerText ?? ''), `page is ${page.scrollWidth} wide`);
  }
  for (const box of root === document.body ? [] : [root, ...root.querySelectorAll('*')]) {
    if (scrolls(css(box).overflowY) && box.scrollWidth > box.clientWidth + 1 && scrolls(css(box).overflowX)) {
      if (box.clientHeight > 160 && visible(box))
        report('page-scroll', box, clean(box.innerText).slice(0, 40), `${box.scrollWidth} in ${box.clientWidth}`);
    }
  }

  // ---- Touch targets, counting a ::before or ::after that enlarges one.
  if (touch) {
    for (const el of root.querySelectorAll('button,a[href],summary,select,input,[role=button],[role=tab],[role=radio]')) {
      if (!visible(el) || el.disabled || layer(el) === undefined) continue;
      const target = /checkbox|radio/.test(el.type ?? '') ? (el.closest('label') ?? el) : el;
      const box = target.getBoundingClientRect();
      let [w, h] = [box.width, box.height];
      if (w < 2 || h < 2 || (css(el).display === 'inline' && el.closest('p'))) continue;
      for (const part of ['::before', '::after']) {
        const style = getComputedStyle(el, part);
        if (style.content === 'none' || style.position !== 'absolute') continue;
        w = Math.max(w, parseFloat(style.width) || 0);
        h = Math.max(h, parseFloat(style.height) || 0);
      }
      if (w < 43.5 || h < 43.5)
        report('touch', el, el.getAttribute('aria-label') ?? el.innerText ?? '', `${Math.round(w)} x ${Math.round(h)}`);
    }
  }
  for (const item of found) item.typed = TYPED.test(item.text);
  return found;
}
