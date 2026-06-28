import React, { useEffect, useRef } from 'react';
import { Animated, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

const DRAWER_HEIGHT = 480;

export default function BottomDrawer({ children, expanded, onToggle }) {
  const anim = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    Animated.spring(anim, {
      toValue: expanded ? 1 : 0,
      useNativeDriver: true,
      speed: 14,
      bounciness: 3,
    }).start();
  }, [expanded]);

  const translateY = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [DRAWER_HEIGHT + 60, 0],
  });

  const backdropOpacity = anim.interpolate({
    inputRange: [0, 1],
    outputRange: [0, 0.7],
  });

  return (
    <>
      {/* Backdrop */}
      <Animated.View
        style={[styles.backdrop, { opacity: backdropOpacity }]}
        pointerEvents={expanded ? 'auto' : 'none'}
      >
        <Pressable style={StyleSheet.absoluteFill} onPress={onToggle} />
      </Animated.View>

      {/* Drawer */}
      <Animated.View style={[styles.drawer, { transform: [{ translateY }] }]}>
        {/* Handle */}
        <Pressable onPress={onToggle} style={styles.handle}>
          <View style={styles.handleBar} />
        </Pressable>

        {/* Content */}
        <ScrollView
          style={styles.content}
          contentContainerStyle={styles.contentInner}
          showsVerticalScrollIndicator={false}
          bounces={false}
        >
          {children}
        </ScrollView>
      </Animated.View>
    </>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#000000',
    zIndex: 90,
  },
  drawer: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: DRAWER_HEIGHT + 60,
    backgroundColor: '#0A0A12',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    zIndex: 100,
    borderTopWidth: 1,
    borderColor: '#1A1A2A',
  },
  handle: {
    alignItems: 'center',
    paddingVertical: 14,
  },
  handleBar: {
    width: 40,
    height: 4,
    borderRadius: 2,
    backgroundColor: '#333344',
  },
  content: {
    flex: 1,
  },
  contentInner: {
    paddingHorizontal: 20,
    paddingBottom: 40,
  },
});
