import { expect, it } from 'vitest';
import { homeStyles } from './homeStyles';

it('keeps overlapping rules in source order, including grouped and dynamic classes', () => {
  const css = [
    '.home{color:red}',
    '.logger{color:blue}',
    '@media(max-width:400px){.btn,.logger{color:orange}.badge-gold{color:gold}}',
    '.home:not(.excluded){color:yellow}',
    '.home{color:green}',
    '@font-face{font-family:Inter;src:url(font.woff2)}',
  ];
  expect(homeStyles(css.join(''), 'className: "btn home badge-" + grade')).toBe(
    [css[0], css[2], css[3], css[4]].join(''),
  );
});

it('drops a rule whose class outside :not(), :is() or :has() the opening code never uses', () => {
  const css = [
    '.home:not(.excluded){color:yellow}',
    '.logger:not(.home){color:blue}',
    ':is(.logger,.settings) .home{color:green}',
    '.logger :is(.home){color:red}',
    '.home:has(.logger) .btn{color:orange}',
    '.home:has(> .logger) .settings{color:purple}',
    '.badge-gold:not(:first-child){color:gold}',
  ];
  expect(homeStyles(css.join(''), 'className: "btn home badge-" + grade')).toBe(
    [css[0], css[2], css[4], css[6]].join(''),
  );
});

it('keeps only the animations its rules or the opening code use', () => {
  const css = [
    '.home{animation:fade .2s ease-out,rise 1s}',
    '.logger{animation-name:spin}',
    '@keyframes fade{to{opacity:1}}',
    '@keyframes rise{to{top:0}}',
    '@keyframes spin{to{rotate:1turn}}',
    '@keyframes pop{to{scale:1}}',
  ];
  expect(homeStyles(css.join(''), 'className: "home"; run("pop")')).toBe(
    [css[0], css[2], css[3], css[5]].join(''),
  );
});
