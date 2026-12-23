import { useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  useWindowDimensions,
  View,
  type TextInputInstance,
} from 'react-native';
import { EMOJI_GROUPS } from '../../../../frontend/src/emojiCatalog';
import {
  EMOJI_ROWS,
  emojiResultRows,
  parseRecentEmojis,
  quickEmojis,
  recentEmojisKey,
  searchEmojis,
  withRecentEmoji,
  type EmojiEntry,
} from '../../../../frontend/src/emojiPicker';
import { reactionChoice, reactionKey } from '../../../../frontend/src/friendFeedData';
import type { WorkoutReactionKind } from '../../../../frontend/src/types';
import { readJson, writeJson } from '../../data/deviceStorage';
import { useUser } from '../../session/SessionProvider';
import { Button, errorMessage } from '../../ui/components';
import { haptics } from '../../ui/haptics';
import { Icon } from '../../ui/Icon';
import { Sheet } from '../../ui/Sheet';
import { useTheme } from '../../ui/theme';

const CELL = 46;
const HEADING = 24;
const TABS = 47;
const GAP = 8;
/** Between one category's last column and the next one's first. */
const GROUP_GAP = 16;
/** The sheet's own side padding, which the rows of emojis run past to its edges. */
const SIDE = 20;
/** The recent row, a category's name, its five rows and the categories. */
const PANEL = 2 * HEADING + (EMOJI_ROWS + 1) * CELL + TABS + 2 * GAP;

/** One top-to-bottom column of the list, which scrolls sideways. */
interface Column {
  key: string;
  emojis: readonly EmojiEntry[];
  group: number;
  /** Where the column starts, and how much of its width is the gap before a new category. */
  offset: number;
  gap: number;
}

function emojiColumns(results: EmojiEntry[] | null, across: number): Column[] {
  const columns: Column[] = [];
  let offset = 0;
  const add = (emojis: readonly EmojiEntry[], rows: number, group: number, name: string) => {
    for (let start = 0; start < emojis.length; start += rows) {
      const gap = start === 0 && group > 0 ? GROUP_GAP : 0;
      columns.push({
        key: `${name}-${start}`,
        emojis: emojis.slice(start, start + rows),
        group,
        offset,
        gap,
      });
      offset += CELL + gap;
    }
  };
  if (results) add(results, emojiResultRows(results.length, across), 0, 'search');
  else EMOJI_GROUPS.forEach((group, index) => add(group.emojis, EMOJI_ROWS, index, group.name));
  return columns;
}

/**
 * Any emoji as a reaction to a workout or comment, laid out like the phone's own keyboard, as on
 * the web: the ones used most recently on top, five rows that scroll sideways, and the categories
 * to jump between below. Search finds one by name, or takes an emoji typed from the keyboard.
 * Choosing your current reaction again, or Remove reaction, takes it away.
 */
export function EmojiReactionSheet({
  title,
  yours,
  busy = false,
  error,
  onChoose,
  onClose,
}: {
  title: string;
  yours: WorkoutReactionKind | null;
  busy?: boolean;
  error?: unknown;
  /** The chosen reaction's saved key; `null` removes yours. */
  onChoose: (reaction: WorkoutReactionKind | null) => void;
  onClose: () => void;
}) {
  const { colors, radius, scheme, type } = useTheme();
  const { width } = useWindowDimensions();
  const recentKey = recentEmojisKey(useUser().id);
  const input = useRef<TextInputInstance>(null);
  const list = useRef<FlatList<Column>>(null);
  // Read once, so the row doesn't reorder under a finger while a choice is being saved.
  const [quick] = useState(() => quickEmojis(parseRecentEmojis(readJson<unknown>(recentKey))));
  const [query, setQuery] = useState('');
  const [focused, setFocused] = useState(false);
  const [group, setGroup] = useState(0);

  const across = Math.max(5, Math.floor((width - SIDE * 2) / CELL));
  const searching = query.trim().length > 0;
  const columns = useMemo(
    () => emojiColumns(searching ? searchEmojis(query) : null, across),
    [across, searching, query],
  );
  const current = reactionChoice(yours);

  const choose = (emoji: string) => {
    haptics.tap();
    const key = reactionKey(emoji);
    if (key === yours) {
      onChoose(null);
      return;
    }
    const recent = parseRecentEmojis(readJson<unknown>(recentKey));
    writeJson(recentKey, withRecentEmoji(recent, emoji));
    onChoose(key);
  };

  const showGroup = (index: number) => {
    haptics.selection();
    setGroup(index);
    const column = columns.find((item) => item.group === index);
    // At once, as on the web: the way there can be hundreds of emojis long.
    if (column)
      list.current?.scrollToOffset({ offset: column.offset + column.gap, animated: false });
  };

  const emojiButton = ([emoji, name]: EmojiEntry) => {
    const mine = reactionKey(emoji) === yours;
    return (
      <Pressable
        key={emoji}
        accessibilityRole="button"
        accessibilityLabel={name}
        accessibilityState={{ selected: mine, disabled: busy }}
        disabled={busy}
        onPress={() => choose(emoji)}
        style={({ pressed }) => [
          styles.cell,
          { borderRadius: radius.md },
          mine && { backgroundColor: colors.accentSoft, borderColor: colors.accent },
          pressed && { backgroundColor: colors.surface2 },
        ]}
      >
        <Text style={styles.emoji}>{emoji}</Text>
      </Pressable>
    );
  };
  const heading = (title: string) => (
    <Text
      accessibilityRole="header"
      style={[styles.heading, type.footnote, { color: colors.muted }]}
    >
      {title}
    </Text>
  );

  return (
    <Sheet visible onClose={onClose} title={title} fit>
      <View
        style={[
          styles.searchBox,
          {
            backgroundColor: colors.surface2,
            borderColor: focused ? colors.accent : colors.lineStrong,
            borderRadius: radius.md,
          },
        ]}
      >
        <Icon name="search" size={18} color={colors.muted} />
        <TextInput
          ref={input}
          value={query}
          onChangeText={setQuery}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          placeholder="Search emoji"
          placeholderTextColor={colors.muted}
          accessibilityLabel="Search emoji"
          returnKeyType="search"
          autoCorrect={false}
          autoCapitalize="none"
          keyboardAppearance={scheme}
          selectionColor={colors.accent}
          style={[type.body, styles.searchInput, { color: colors.text }]}
        />
        {!!query && (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Clear search"
            onPress={() => {
              setQuery('');
              input.current?.focus();
            }}
            style={styles.clearButton}
          >
            <Icon name="close" size={16} color={colors.muted} />
          </Pressable>
        )}
      </View>

      <View style={styles.panel}>
        {!searching && (
          <View>
            {heading(quick.title)}
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              keyboardShouldPersistTaps="handled"
              style={styles.edge}
              contentContainerStyle={styles.edgeContent}
            >
              {quick.emojis.map(emojiButton)}
            </ScrollView>
          </View>
        )}
        <View>
          {!searching && heading(EMOJI_GROUPS[group].name)}
          <FlatList
            ref={list}
            // A new list for a search, so its results start from the first one.
            key={searching ? 'search' : 'all'}
            testID="emoji-list"
            horizontal
            data={columns}
            keyExtractor={(column) => column.key}
            extraData={[yours, busy]}
            keyboardShouldPersistTaps="handled"
            showsHorizontalScrollIndicator={false}
            style={[styles.edge, { height: EMOJI_ROWS * CELL }]}
            contentContainerStyle={styles.edgeContent}
            initialNumToRender={across + 2}
            windowSize={7}
            getItemLayout={(_data, index) => ({
              length: CELL + columns[index].gap,
              offset: SIDE + columns[index].offset,
              index,
            })}
            onScroll={(event) => {
              if (searching) return;
              const left = event.nativeEvent.contentOffset.x + 8;
              let at = 0;
              for (const column of columns) {
                if (column.offset > left) break;
                at = column.group;
              }
              if (at !== group) setGroup(at);
            }}
            scrollEventThrottle={64}
            ListEmptyComponent={
              <Text style={[styles.empty, type.callout, { color: colors.muted }]}>
                No emoji found
              </Text>
            }
            renderItem={({ item }) => (
              <View style={{ marginLeft: item.gap }}>{item.emojis.map(emojiButton)}</View>
            )}
          />
        </View>
        {!searching && (
          <View
            accessibilityLabel="Emoji categories"
            style={[styles.tabs, { borderTopColor: colors.line }]}
          >
            {EMOJI_GROUPS.map((item, index) => {
              const active = index === group;
              return (
                <Pressable
                  key={item.name}
                  accessibilityRole="tab"
                  accessibilityLabel={item.name}
                  accessibilityState={{ selected: active }}
                  onPress={() => showGroup(index)}
                  style={[
                    styles.tab,
                    { borderRadius: radius.sm },
                    active && { backgroundColor: colors.accentSoft },
                  ]}
                >
                  <Text
                    style={[
                      styles.tabEmoji,
                      scheme === 'dark' && styles.tabEdge,
                      !active && styles.tabIdle,
                    ]}
                  >
                    {item.icon}
                  </Text>
                </Pressable>
              );
            })}
          </View>
        )}
      </View>

      {!!error && (
        <Text accessibilityRole="alert" style={[type.footnote, { color: colors.danger }]}>
          {errorMessage(error)}
        </Text>
      )}
      {busy && <ActivityIndicator size="small" color={colors.accentText} />}
      {current && (
        <Button
          label={`${current.emoji}  Remove reaction`}
          accessibilityLabel="Remove reaction"
          variant="secondary"
          block
          disabled={busy}
          onPress={() => {
            haptics.tap();
            onChoose(null);
          }}
        />
      )}
    </Sheet>
  );
}

const styles = StyleSheet.create({
  searchBox: {
    flexDirection: 'row',
    alignItems: 'center',
    minHeight: 46,
    borderWidth: 1,
    paddingHorizontal: 12,
    gap: 8,
  },
  searchInput: { flex: 1, minWidth: 0, minHeight: 44, paddingVertical: 0 },
  clearButton: {
    width: 44,
    height: 44,
    marginRight: -10,
    alignItems: 'center',
    justifyContent: 'center',
  },
  // As tall while searching as with the recent row and categories, so the search stays put.
  panel: { minHeight: PANEL, gap: GAP },
  heading: { height: HEADING, fontWeight: '600' },
  // Rows run to the sheet's edges, where a cut-off emoji shows there are more.
  edge: { marginHorizontal: -SIDE },
  edgeContent: { paddingHorizontal: SIDE },
  cell: {
    width: CELL,
    height: CELL,
    borderWidth: 1,
    borderColor: 'transparent',
    alignItems: 'center',
    justifyContent: 'center',
  },
  emoji: { fontSize: 30 },
  tabs: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    borderTopWidth: StyleSheet.hairlineWidth,
    height: TABS,
    paddingTop: 6,
  },
  tab: {
    flex: 1,
    maxWidth: 44,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  tabEmoji: { fontSize: 20 },
  tabIdle: { opacity: 0.5 },
  // A light edge, so the black cat stands out from the dark sheet, as on the web.
  tabEdge: { textShadowColor: 'rgba(255, 255, 255, 0.75)', textShadowRadius: 2 },
  empty: { paddingVertical: 24 },
});
