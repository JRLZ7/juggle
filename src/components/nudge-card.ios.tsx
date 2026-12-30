import { DatePicker, Host } from '@expo/ui/swift-ui';
import { labelsHidden } from '@expo/ui/swift-ui/modifiers';
import { useState } from 'react';
import {
  Linking,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import type { NudgeTime } from '@/nudge/nudges';
import { useTheme } from '@/theme/tokens';

import { Choice } from './ai-apps';
import { ActionButton } from './goal-menu';
import type { NudgeCardProps } from './nudge-card';

/** Turns the morning nudge on, and sets when it comes. */
export function NudgeCard({ nudge, open, onClose }: NudgeCardProps) {
  const theme = useTheme();
  const [refused, setRefused] = useState(false);
  const { time } = nudge;
  const change = async (next: NudgeTime) => {
    setRefused(!(await nudge.change(next)));
  };
  const close = () => {
    setRefused(false);
    onClose();
  };
  const at = new Date();
  at.setHours(time.hour, time.minute, 0, 0);

  return (
    <Modal
      transparent
      visible={open}
      animationType="fade"
      onRequestClose={close}
    >
      <View style={styles.overlay}>
        <Pressable
          testID="nudge-backdrop"
          accessibilityLabel="Close"
          onPress={close}
          style={[StyleSheet.absoluteFill, styles.backdrop]}
        />
        <View
          testID="nudge-card"
          style={[
            styles.card,
            { backgroundColor: theme.surface, borderColor: theme.border },
          ]}
        >
          <Choice
            testID="nudge-switch"
            label="Morning nudge"
            hint="Tells you what is planned for today. Skips days with nothing planned."
            value={time.on}
            onChange={(on) => change({ ...time, on })}
          />
          {time.on ? (
            <View style={styles.row}>
              <Text style={[styles.label, { color: theme.textPrimary }]}>
                Time
              </Text>
              <Host
                matchContents
                colorScheme={theme.dark ? 'dark' : 'light'}
                style={styles.picker}
              >
                <DatePicker
                  title="Time"
                  selection={at}
                  displayedComponents={['hourAndMinute']}
                  modifiers={[labelsHidden()]}
                  onDateChange={(date) =>
                    change({
                      on: true,
                      hour: date.getHours(),
                      minute: date.getMinutes(),
                    })
                  }
                />
              </Host>
            </View>
          ) : null}
          {refused ? (
            <>
              <Text
                testID="nudge-refused"
                accessibilityRole="alert"
                style={[styles.about, { color: theme.textSecondary }]}
              >
                Your iPhone does not let Juggle send notifications yet.
              </Text>
              <ActionButton
                testID="nudge-settings"
                label="Open Settings"
                onPress={() => Linking.openSettings()}
              />
            </>
          ) : null}
          <ActionButton testID="nudge-done" label="Done" onPress={close} />
        </View>
      </View>
    </Modal>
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
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    minHeight: 36,
  },
  label: { fontSize: 15, lineHeight: 21 },
  picker: { minHeight: 36 },
  about: { fontSize: 13, lineHeight: 18 },
});
