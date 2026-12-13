import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useState } from 'react';
import { Alert } from 'react-native';
import {
  FRESH_START_KIND_LABELS,
  FRESH_START_KINDS,
  freshStartPath,
  freshStartsOf,
  type FreshStartKind,
} from '../../../../frontend/src/freshStartView';
import { blockDay } from '../../../../frontend/src/trainingBlocks';
import { freshStartDateError } from '../../../../frontend/src/trainingSettings';
import type { TrainingBlocks } from '../../../../frontend/src/types';
import { localDate } from '../../../../frontend/src/utils';
import { apiGet, apiSend } from '../../data/api';
import { collectionKeys, queryKeys } from '../../data/queries';
import { Button, errorMessage, ErrorState, Loading } from '../../ui/components';
import { Icon } from '../../ui/Icon';
import { useTheme } from '../../ui/theme';
import { OFFLINE_MESSAGE, waitingForNetwork } from '../../data/offline';
import { promptText } from '../../ui/prompts';
import { showToast } from '../../ui/Toast';
import { blockKeys } from '../blocks/blockQueries';
import { Row, Section, SectionError, SettingsPage } from './SettingsList';

const PATH = '/api/training-blocks';
const KEY = ['training-blocks'] as const;

const HELP =
  'Lifts from a training fresh start form a new baseline until the next one, and exercise graphs open at it. All-time records still count.\n\nBody graphs open at your latest body fresh start, such as the start of a cut or a bulk.';

export function FreshStartsScreen() {
  const query = useQuery({
    queryKey: KEY,
    queryFn: ({ signal }) => apiGet<TrainingBlocks>(PATH, signal),
  });
  if (waitingForNetwork(query))
    return <ErrorState message={OFFLINE_MESSAGE} onRetry={() => void query.refetch()} />;
  if (query.isPending) return <Loading label="Loading fresh starts" />;
  if (!query.data)
    return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;

  return (
    <SettingsPage>
      {FRESH_START_KINDS.map((kind) => (
        <FreshStartKindSections key={kind} kind={kind} config={query.data} />
      ))}
    </SettingsPage>
  );
}

function FreshStartKindSections({
  kind,
  config,
}: {
  kind: FreshStartKind;
  config: TrainingBlocks;
}) {
  const client = useQueryClient();
  const { colors } = useTheme();
  const label = FRESH_START_KIND_LABELS[kind];
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState(localDate);
  const [error, setError] = useState<string | null>(null);
  const save = useMutation({
    mutationFn: ({ date, remove }: { date: string; remove?: boolean }) =>
      remove
        ? apiSend<TrainingBlocks>(`${freshStartPath(kind)}/${date}`, 'DELETE')
        : apiSend<TrainingBlocks>(freshStartPath(kind), 'POST', { start_date: date }),
    onSuccess: (saved, { remove }) => {
      // The logger's PR badges and the graphs each keep a copy of the fresh starts.
      client.setQueryData(KEY, saved);
      client.setQueryData(blockKeys.all, saved);
      void client.invalidateQueries({ queryKey: KEY });
      void client.invalidateQueries({ queryKey: queryKeys.personalRecords });
      void client.invalidateQueries({ queryKey: ['dashboard'] });
      void client.invalidateQueries({ queryKey: collectionKeys.all });
      showToast(`${label} fresh start ${remove ? 'removed' : 'saved'}`);
    },
    onError: (reason) => setError(errorMessage(reason)),
  });

  const starts = [...freshStartsOf(config, kind)].reverse();
  const lower = label.toLowerCase();
  const current = starts[0] ? blockDay(starts[0], true) : 'None';
  function add() {
    const invalid = freshStartDateError(date, localDate(), starts);
    setError(invalid);
    if (!invalid) save.mutate({ date });
  }
  function remove(date: string) {
    Alert.alert(`Remove ${lower} fresh start?`, blockDay(date, true), [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Remove',
        style: 'destructive',
        onPress: () => {
          setError(null);
          save.mutate({ date, remove: true });
        },
      },
    ]);
  }
  function chooseDate() {
    promptText({
      title: `${label} fresh start date`,
      value: date,
      placeholder: 'YYYY-MM-DD',
      submitLabel: 'Set date',
      onSubmit: (next) => {
        const trimmed = next.trim();
        const invalid = freshStartDateError(trimmed, localDate(), []);
        setError(invalid);
        if (!invalid) setDate(trimmed);
      },
    });
  }
  return (
    <>
      <Section
        title={label}
        action={
          kind === 'training' ? (
            <Button
              label="?"
              accessibilityLabel="About fresh starts"
              variant="link"
              onPress={() => Alert.alert('Fresh starts', HELP)}
            />
          ) : undefined
        }
      >
        <Row
          label="Current fresh start"
          value={current}
          accessibilityLabel={`${label} fresh starts, current ${current}`}
          expanded={open}
          chevron={false}
          accessory={
            <Icon name={open ? 'chevronUp' : 'chevronDown'} size={14} color={colors.muted} />
          }
          onPress={() => setOpen(!open)}
        />
        {open && (
          <Row
            label="Fresh start date"
            value={blockDay(date, true)}
            accessibilityLabel={`${label} fresh start date, ${blockDay(date, true)}`}
            disabled={save.isPending}
            onPress={chooseDate}
          />
        )}
        {open && (
          <Row
            label="Start fresh"
            icon="plus"
            accessibilityLabel={`Start fresh for ${lower}`}
            disabled={save.isPending}
            chevron={false}
            onPress={add}
          />
        )}
      </Section>
      {open && <SectionError message={error} />}
      {open && starts.length > 0 && (
        <Section title={`Saved ${lower} fresh starts`}>
          {starts.map((item, index) => (
            <Row
              key={item}
              label={blockDay(item, true)}
              value={index === 0 ? 'Current' : undefined}
              accessibilityLabel={`Remove ${lower} fresh start on ${blockDay(item, true)}${index === 0 ? ', current' : ''}`}
              disabled={save.isPending}
              onPress={() => remove(item)}
            />
          ))}
        </Section>
      )}
    </>
  );
}
