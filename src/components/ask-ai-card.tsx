import { useEffect, useState } from 'react';
import {
  Modal,
  Platform,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { AI_PLACES, type AiAsk, type AiPlace, messageFor } from '@/ai/ask';
import { hasKeyboard } from '@/shortcuts/use-shortcuts';
import { listApps } from '@/sync/ai-apps';
import { supabase } from '@/sync/supabase';
import { useTheme } from '@/theme/tokens';

import { ActionButton } from './goal-menu';

const CHOICES: { label: string; ask: AiAsk }[] = [
  { label: 'Set up my goals', ask: { kind: 'setup' } },
  { label: 'Plan my week', ask: { kind: 'plan' } },
  { label: 'Check in', ask: { kind: 'check-in' } },
];

interface AskAiProps {
  /** What to ask, or `menu` to choose it here. */
  asking: AiAsk | 'menu';
  place: AiPlace | null;
  onPlace(place: AiPlace): void;
  /** Opens the AI app with the message for it. */
  onAsk(ask: AiAsk, place: AiPlace): void;
  onConnect(): void;
  onClose(): void;
}

/** Leads to the person's own AI app, with the right message ready there. */
export function AskAiCard({
  asking,
  ...props
}: Omit<AskAiProps, 'asking'> & { asking: AskAiProps['asking'] | null }) {
  return (
    <Modal
      transparent
      visible={asking !== null}
      animationType="fade"
      onRequestClose={props.onClose}
    >
      {asking ? <Card asking={asking} {...props} /> : null}
    </Modal>
  );
}

function Card({
  asking,
  place,
  onPlace,
  onAsk,
  onConnect,
  onClose,
}: AskAiProps) {
  const theme = useTheme();
  const [ask, setAsk] = useState(asking === 'menu' ? null : asking);
  const [choosing, setChoosing] = useState(false);
  const [connected, setConnected] = useState(true);
  const [copied, setCopied] = useState(false);

  useEffect(() => {
    if (!supabase) return;
    // When this cannot be told, the AI app will say so itself.
    listApps(supabase).then(
      (apps) => setConnected(apps.length > 0),
      () => {},
    );
  }, []);

  const start = (next: AiAsk) => {
    if (place) onAsk(next, place);
    else setAsk(next);
  };
  const choose = (next: AiPlace) => {
    onPlace(next);
    if (ask) onAsk(ask, next);
    else setChoosing(false);
  };
  const copy = async () => {
    if (!ask) return;
    try {
      await navigator.clipboard.writeText(messageFor(ask));
      setCopied(true);
    } catch {
      // The other ways are still there.
    }
  };

  const places: AiPlace[] = hasKeyboard()
    ? ['claude-app', 'claude', 'chatgpt']
    : ['claude', 'chatgpt'];
  const nameOf = (id: AiPlace) =>
    id === 'claude' && hasKeyboard() ? 'Claude website' : AI_PLACES[id].name;
  const view = !connected ? 'connect' : ask || choosing ? 'places' : 'menu';
  const [title, about] = {
    connect: [
      'Connect your AI first',
      'Then Claude or ChatGPT can see your goals and help you plan them.',
    ],
    places: [
      'Where do you use AI?',
      'It opens with the message ready, and you press send. Juggle remembers your choice.',
    ],
    menu: [
      'Plan with AI',
      'It asks a few questions, and adds nothing until you say yes.',
    ],
  }[view];

  return (
    <View style={styles.overlay}>
      <Pressable
        testID="ask-ai-backdrop"
        accessibilityLabel="Close"
        onPress={onClose}
        style={[StyleSheet.absoluteFill, styles.backdrop]}
      />
      <View
        testID="ask-ai-card"
        style={[
          styles.card,
          { backgroundColor: theme.surface, borderColor: theme.border },
        ]}
      >
        <View style={styles.words}>
          <Text
            accessibilityRole="header"
            style={[styles.title, { color: theme.textPrimary }]}
          >
            {title}
          </Text>
          <Text style={[styles.about, { color: theme.textSecondary }]}>
            {about}
          </Text>
        </View>
        <View style={styles.actions}>
          {view === 'connect' ? (
            <ActionButton
              testID="ask-ai-connect"
              label="Connect"
              filled
              onPress={onConnect}
            />
          ) : null}
          {view === 'places'
            ? places.map((id) => (
                <ActionButton
                  key={id}
                  testID={`ask-ai-${id}`}
                  label={nameOf(id)}
                  onPress={() => choose(id)}
                />
              ))
            : null}
          {view === 'menu'
            ? CHOICES.map((choice) => (
                <ActionButton
                  key={choice.ask.kind}
                  testID={`ask-ai-${choice.ask.kind}`}
                  label={choice.label}
                  onPress={() => start(choice.ask)}
                />
              ))
            : null}
          {view === 'places' && ask && Platform.OS === 'web' ? (
            <QuietLink
              testID="ask-ai-copy"
              text={copied ? 'Copied' : 'Copy the message instead'}
              onPress={copy}
            />
          ) : null}
          {view === 'menu' && place ? (
            <QuietLink
              testID="ask-ai-change"
              text={`Opens in: ${nameOf(place)} · Change`}
              onPress={() => setChoosing(true)}
            />
          ) : null}
        </View>
      </View>
    </View>
  );
}

function QuietLink({
  testID,
  text,
  onPress,
}: {
  testID: string;
  text: string;
  onPress(): void;
}) {
  const theme = useTheme();
  return (
    <Pressable
      testID={testID}
      accessibilityRole="button"
      onPress={onPress}
      style={({ pressed }) => [styles.quiet, pressed && { opacity: 0.7 }]}
    >
      <Text style={[styles.quietText, { color: theme.textSecondary }]}>
        {text}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  overlay: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  backdrop: { backgroundColor: 'rgba(0, 0, 0, 0.4)' },
  card: {
    width: '100%',
    maxWidth: 340,
    borderRadius: 24,
    borderWidth: StyleSheet.hairlineWidth,
    padding: 20,
    gap: 18,
    boxShadow: '0 12px 40px rgba(0, 0, 0, 0.18)',
  },
  words: { gap: 6 },
  title: { fontSize: 18, lineHeight: 24, fontWeight: '600' },
  about: { fontSize: 15, lineHeight: 21 },
  actions: { gap: 8 },
  quiet: { minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  quietText: { fontSize: 14, lineHeight: 20, fontWeight: '500' },
});
