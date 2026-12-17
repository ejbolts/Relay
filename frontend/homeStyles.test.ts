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
