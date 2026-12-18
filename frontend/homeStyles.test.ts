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
