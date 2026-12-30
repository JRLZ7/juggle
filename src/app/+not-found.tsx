import { router } from 'expo-router';

import { CardPage } from '@/components/card-page';
import { ActionButton } from '@/components/goal-menu';

export default function NotFoundScreen() {
  return (
    <CardPage
      testID="not-found"
      title="Nothing here"
      about="This page does not exist, or it moved. Your goals are safe."
    >
      <ActionButton
        testID="not-found-home"
        label="Open Juggle"
        filled
        onPress={() => router.replace('/')}
      />
    </CardPage>
  );
}
