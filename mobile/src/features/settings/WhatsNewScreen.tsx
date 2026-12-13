import { onlineManager } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';
import { Image, Linking, StyleSheet, Text, View } from 'react-native';
import releaseHistory from '../../../../frontend/release-history.json';
import {
  announcedRelease,
  compareVersions,
  formatReleaseDate,
  formatReleaseVersion,
  parseReleaseHistory,
  releaseChangeParts,
  type Release,
  type ReleaseImage,
} from '../../../../frontend/src/releaseMetadata';
import { Button, Card, errorMessage, ErrorState, Loading } from '../../ui/components';
import { clientVersionHeaders } from '../../data/api';
import { showToast, toastAccount } from '../../ui/Toast';
import { OFFLINE_MESSAGE, waitingForNetwork } from '../../data/offline';
import { useTheme } from '../../ui/theme';
import { ReleaseTrailer } from '../review/ReleaseTrailer';
import { useServerRelease } from './settingsData';
import { Row, Section, SettingsPage } from './SettingsList';

/** The release notes of the Relay the server runs, as the web's What's new shows them. */
export function WhatsNewScreen() {
  const [expanded, setExpanded] = useState<string | null>(null);
  const query = useServerRelease();
  if (waitingForNetwork(query))
    return <ErrorState message={OFFLINE_MESSAGE} onRetry={() => void query.refetch()} />;
  if (query.isPending) return <Loading label="Loading release notes" />;
  if (!query.data)
    return <ErrorState message={errorMessage(query.error)} onRetry={() => void query.refetch()} />;
  async function check() {
    const account = toastAccount();
    const result = onlineManager.isOnline() ? await query.refetch({ cancelRefetch: false }) : null;
    if (!result?.data || result.error) {
      showToast('Could not check for updates. Check your connection and try again.', undefined, {
        account,
        variant: 'warning',
      });
      return;
    }
    // The server can announce a newer release before a native build reaches the stores.
    const installed = clientVersionHeaders()['X-Relay-Version'];
    const version = result.data.version;
    showToast(
      installed && compareVersions(version, installed) <= 0
        ? 'Up to date'
        : `Relay ${version} is live on the server.`,
      undefined,
      { account },
    );
  }

  const release = announcedRelease(query.data);
  const history =
    parseReleaseHistory(
      releaseHistory.filter(({ version }) => compareVersions(version, release.version) < 0),
      release.version,
    ) ?? [];
  return (
    <SettingsPage>
      <ReleaseDetails release={release}>
        <Button
          label="Check for updates"
          variant="secondary"
          loading={query.isFetching}
          onPress={() => void check()}
        />
      </ReleaseDetails>
      {history.length > 0 && (
        <Section title="Earlier versions">
          {history.map((item) => (
            <View key={item.version}>
              <Row
                label={formatReleaseVersion(item.version)}
                value={item.title}
                accessibilityLabel={`${formatReleaseVersion(item.version)}, ${item.title}${expanded === item.version ? ', expanded' : ''}`}
                onPress={() => setExpanded(expanded === item.version ? null : item.version)}
              />
              {expanded === item.version && (
                <View style={{ padding: 14, gap: 14 }}>
                  <ReleaseDetails release={item} />
                </View>
              )}
            </View>
          ))}
        </Section>
      )}
    </SettingsPage>
  );
}

function ReleaseDetails({ release, children }: { release: Release; children?: ReactNode }) {
  const { colors, type } = useTheme();
  const media = release.highlights?.length
    ? release.highlights.map((highlight) => ({
        title: highlight.title,
        caption: highlight.description,
        image: highlight.image,
      }))
    : release.image
      ? [{ title: null, caption: null, image: release.image }]
      : [];
  return (
    <>
      <View style={{ gap: 4 }}>
        <Text style={[type.eyebrow, { color: colors.accentText }]}>
          VERSION {formatReleaseVersion(release.version)}
          {release.date ? ` · ${formatReleaseDate(release.date).toUpperCase()}` : ''}
        </Text>
        <Text accessibilityRole="header" style={[type.largeTitle, { color: colors.text }]}>
          {release.title}
        </Text>
      </View>
      {release.video && <ReleaseTrailer video={release.video} />}
      <Text style={[type.body, { color: colors.secondary }]}>{release.summary}</Text>
      {children}
      {media.map((item) => (
        <Card key={item.image.url} style={{ padding: 0, gap: 0, overflow: 'hidden' }}>
          <ReleasePicture image={item.image} />
          {!!item.title && (
            <View style={{ padding: 14, gap: 4 }}>
              <Text style={[type.headline, { color: colors.text }]}>{item.title}</Text>
              <Text style={[type.callout, { color: colors.secondary }]}>{item.caption}</Text>
            </View>
          )}
        </Card>
      ))}
      <View style={{ gap: 10 }}>
        <Text accessibilityRole="header" style={[type.headline, { color: colors.text }]}>
          Changes
        </Text>
        {release.changes.map((change) => {
          const parts = releaseChangeParts(change);
          return (
            <View key={change} style={styles.change}>
              <Text style={[type.body, { color: colors.muted }]}>•</Text>
              <Text style={[type.body, { color: colors.text, flex: 1 }]}>
                {parts.title && <Text style={{ fontWeight: '700' }}>{parts.title} </Text>}
                {parts.text}
              </Text>
            </View>
          );
        })}
      </View>
      <Button
        label="All release notes"
        icon="external"
        variant="secondary"
        onPress={() => void Linking.openURL(release.url)}
      />
    </>
  );
}

/** A release image at its own shape, once it loads; nothing if it can't. */
function ReleasePicture({ image }: { image: ReleaseImage }) {
  const { colors } = useTheme();
  const [ratio, setRatio] = useState<number | null>(null);
  const [failed, setFailed] = useState(false);
  if (failed) return null;
  return (
    <Image
      source={{ uri: image.url }}
      accessibilityLabel={image.alt}
      accessibilityIgnoresInvertColors
      resizeMode="contain"
      onLoad={(event) => {
        const { width, height } = event.nativeEvent.source;
        if (width && height) setRatio(width / height);
      }}
      onError={() => setFailed(true)}
      style={{ width: '100%', aspectRatio: ratio ?? 16 / 10, backgroundColor: colors.surface2 }}
    />
  );
}

const styles = StyleSheet.create({
  change: { flexDirection: 'row', gap: 10 },
});
