import { Ionicons } from '@react-native-vector-icons/ionicons/static';
import { useEffect, useState } from 'react';
import { Image, StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';

import type { Exercise } from '@/catalog/types';
import { radius, useColors } from '@/design';

interface Props {
  exercise: Exercise;
  /** Flip between start and end frames to show the movement. */
  animate?: boolean;
  style?: StyleProp<ViewStyle>;
}

export function ExerciseImage({ exercise, animate = false, style }: Props) {
  const c = useColors();
  const [frame, setFrame] = useState(0);
  const [failed, setFailed] = useState(false);
  const frames = exercise.imageUrls;

  useEffect(() => {
    if (!animate || frames.length < 2) return;
    const t = setInterval(() => setFrame((f) => (f + 1) % frames.length), 900);
    return () => clearInterval(t);
  }, [animate, frames.length]);

  return (
    <View style={[styles.box, { backgroundColor: c.surfaceAlt }, style]}>
      {frames.length && !failed ? (
        <>
          {/* Render every frame and only show the current one, so switching never flashes while loading. */}
          {frames.map((uri, i) => (
            <Image
              key={uri}
              source={{ uri }}
              resizeMode="contain"
              onError={() => setFailed(true)}
              style={[StyleSheet.absoluteFill, i !== frame && styles.hidden]}
              accessibilityLabel={`${exercise.name}, ${i === 0 ? 'start' : 'end'} position`}
            />
          ))}
        </>
      ) : (
        <Ionicons name={exercise.category === 'cardio' ? 'walk-outline' : 'body-outline'} size={36} color={c.textMuted} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  hidden: { opacity: 0 },
  box: { borderRadius: radius.md, overflow: 'hidden', alignItems: 'center', justifyContent: 'center', aspectRatio: 4 / 3 },
});
