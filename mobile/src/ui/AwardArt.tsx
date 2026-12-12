import {
  Children,
  createElement,
  Fragment,
  isValidElement,
  memo,
  useId,
  type ReactNode,
  type ElementType,
} from 'react';
import { View } from 'react-native';
import Svg, {
  Circle,
  ClipPath,
  Defs,
  Ellipse,
  G,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Text,
} from 'react-native-svg';
import {
  profileBorderShapes,
  hasProfileBorderArt,
} from '../../../frontend/src/profileBorderShapes';
import { badgeShapes } from '../../../frontend/src/profileBadgeShapes';

// The two clients draw the same paths, gradients and ornaments. Translate the shared SVG
// elements to native primitives, omitting the web-only animation classes.
const elements: Record<string, ElementType> = {
  circle: Circle,
  clipPath: ClipPath,
  defs: Defs,
  ellipse: Ellipse,
  g: G,
  linearGradient: LinearGradient,
  path: Path,
  radialGradient: RadialGradient,
  rect: Rect,
  stop: Stop,
  text: Text,
};
function shapes(nodes: ReactNode): ReactNode {
  return Children.map(nodes, (node) => {
    if (
      !isValidElement<{
        children?: ReactNode;
        className?: string;
        fontFamily?: string;
        fontWeight?: number;
      }>(node)
    )
      return node;
    const { children, ...props } = node.props;
    if (node.type === Fragment) return shapes(children);
    const component = elements[String(node.type)];
    if (!component) return null;
    delete props.className;
    if (props.fontFamily === 'inherit') delete props.fontFamily;
    return createElement(
      component,
      { ...props, ...(props.fontWeight ? { fontWeight: String(props.fontWeight) } : {}) },
      node.type === 'text' ? children : shapes(children),
    );
  });
}

export const Medal = memo(function Medal({
  badgeKey,
  kind,
  size,
}: {
  badgeKey: string;
  kind: string;
  size: number;
}) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  return (
    <Svg width={size} height={size} viewBox="0 0 52 52" pointerEvents="none">
      {shapes(badgeShapes({ key: badgeKey, kind }, 'bd' + id))}
    </Svg>
  );
});

export const Frame = memo(function Frame({
  border,
  size,
}: {
  border?: string | null;
  size: number;
}) {
  const id = useId().replace(/[^a-z0-9]/gi, '');
  if (!hasProfileBorderArt(border)) return null;
  // Native SVG clips at its viewport. Mythic blades reach nearly 90 units
  // from (60, 60), well past the web SVG's overflow-visible 70-unit radius.
  const margin = size * 0.5;
  return (
    <View pointerEvents="none" style={{ position: 'absolute', top: -margin, left: -margin }}>
      <Svg width={size + 2 * margin} height={size + 2 * margin} viewBox="-40 -40 200 200">
        {shapes(profileBorderShapes(border, 'pb' + id))}
      </Svg>
    </View>
  );
});
