// Bots Management Screen Component

import React, { useState, useEffect, useCallback, FC } from 'react';
import {
  View,
  Text,
  StyleSheet,
  FlatList,
  TouchableOpacity,
  Alert,
  RefreshControl,
  ActivityIndicator,
  TextInput,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as NetInfo from '@react-native-community/netinfo'; // For connectivity
import Toast from 'react-native-toast-message'; // For toasts
import { useNavigation } from '@react-navigation/native'; // For navigation

// Import auth context
import { useAuth } from '../../contexts/AuthContext'; // Adjust path if needed

// Import services and types
import apiService from '../../services/api';
import offlineManager from '../../services/offline';
import { Bot } from '../../types';
import {
  COLORS,
  SPACING,
  FONT_SIZES,
  BORDER_RADIUS,
  SHADOWS,
  REFRESH_INTERVALS,
  BOT_STATUSES,
  ERROR_MESSAGES,
  SUCCESS_MESSAGES,
  SCREEN_NAMES,
} from '../../constants';

// Import components (assumed to exist)
import NetworkStatusIndicator from '../../components/common/NetworkStatusIndicator';
import OfflineIndicator from '../../components/common/OfflineIndicator';

interface BotItemProps {
  bot: Bot;
  onPress: () => void;
  onTerminate: () => void;
}

const BotItem: FC<BotItemProps> = ({ bot, onPress, onTerminate }) => {
  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case BOT_STATUSES.ACTIVE:
        return COLORS.success;
      case 'inactive':
        return COLORS.warning;
      case BOT_STATUSES.OFFLINE:
        return COLORS.error;
      default:
        return COLORS.info;
    }
  };

  const getStatusIcon = (status: string) => {
    switch (status.toLowerCase()) {
      case BOT_STATUSES.ACTIVE:
        return 'radio-button-on';
      case 'inactive':
        return 'radio-button-off';
      case BOT_STATUSES.OFFLINE:
        return 'cloud-offline';
      default:
        return 'help-circle';
    }
  };

  return (
    <TouchableOpacity style={styles.botItem} onPress={onPress}>
      <View style={styles.botIcon}>
        <Ionicons name="hardware-chip" size={24} color={COLORS.primary} />
      </View>

      <View style={styles.botInfo}>
        <View style={styles.botHeader}>
          <Text style={styles.botName} numberOfLines={1}>
            {bot.hostname || bot.id}
          </Text>
          <View style={[styles.statusBadge, { backgroundColor: getStatusColor(bot.status) }]}>
            <Ionicons name={getStatusIcon(bot.status)} size={12} color="#ffffff" />
            <Text style={styles.statusText}>{bot.status}</Text>
          </View>
        </View>

        <Text style={styles.botDetails} numberOfLines={1}>
          {`${bot.os_info} - ${bot.ip_address}`} {/* Fixed: Replaced '•' with ' - ' for Stakpak safety */}
        </Text>

        <Text style={styles.botLastSeen}>
          Last seen: {bot.last_seen ? new Date(bot.last_seen).toLocaleString() : 'Never'}
        </Text>

        <View style={styles.capabilities}>
          {Object.entries(bot.capabilities).map(([key, enabled]) =>
            enabled ? (
              <View key={key} style={styles.capabilityTag}>
                <Text style={styles.capabilityText}>{key.replace('_', ' ')}</Text>
              </View>
            ) : null
          )}
        </View>
      </View>

      <TouchableOpacity style={styles.terminateButton} onPress={onTerminate}>
        <Ionicons name="power" size={20} color={COLORS.error} />
      </TouchableOpacity>
    </TouchableOpacity>
  );
};

export const BotScreen: FC = () => {
  const navigation = useNavigation();
  const { token } = useAuth(); // From AuthContext
  const [bots, setBots] = useState<Bot[]>([]);
  const [filteredBots, setFilteredBots] = useState<Bot[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fromCache, setFromCache] = useState({ bots: false });

  // Navigation with proper typing
  const handleBotPress = (bot: Bot) => {
    (navigation as any).navigate('BotDetails', { botId: bot.id });
  };

  useEffect(() => {
    if (!token) {
      Alert.alert('Auth Error', ERROR_MESSAGES.AUTH_ERROR);
      (navigation as any).navigate(SCREEN_NAMES.LOGIN, {});
      return;
    }
    loadBots();

    // Set up auto-refresh (online only)
    const interval = setInterval(async () => {
      const netInfo = await NetInfo.fetch();
      if (netInfo.isConnected) {
        loadBots();
      }
    }, REFRESH_INTERVALS.BOTS);

    return () => clearInterval(interval);
  }, [token]);

  // Filter bots on search
  useEffect(() => {
    const filtered = bots.filter(
      (b) =>
        b.hostname?.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.os_info.toLowerCase().includes(searchQuery.toLowerCase()) ||
        b.ip_address.includes(searchQuery)
    );
    setFilteredBots(filtered);
  }, [bots, searchQuery]);

  const loadBots = async () => {
    try {
      setLoading(true);

      // Check connectivity
      const netInfo = await NetInfo.fetch();
      if (!netInfo.isConnected) {
        Toast.show({ type: 'warning', text1: 'Offline', text2: ERROR_MESSAGES.NETWORK_ERROR });
        const cachedBots = await offlineManager.getCachedData('bots');
        if (cachedBots) {
          setBots(cachedBots);
          setFromCache({ bots: true });
        }
        setLoading(false);
        return;
      }

      const result = await apiService.getBotsOfflineAware(token || undefined);
      if (result.success) {
        setBots(result.data || []);
        setFromCache({ bots: result.fromCache || false });
      } else {
        Toast.show({ type: 'error', text1: 'Error', text2: ERROR_MESSAGES.SERVER_ERROR });
      }
    } catch (error) {
      console.error('Failed to load bots:', error);
      Toast.show({ type: 'error', text1: 'Error', text2: ERROR_MESSAGES.UNKNOWN_ERROR });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadBots().finally(() => {
      Toast.show({ type: 'success', text1: 'Refreshed', text2: SUCCESS_MESSAGES.SETTINGS_UPDATED });
    });
  }, []);

  const handleTerminateBot = (bot: Bot) => {
    Alert.alert(
      'Terminate Bot',
      `Are you sure you want to terminate ${bot.hostname || bot.id}?`,
      [
        { text: 'Cancel', style: 'cancel' },
        {
          text: 'Terminate',
          style: 'destructive',
          onPress: async () => {
            try {
              const result = await apiService.terminateBot(bot.id);
              if (result.success) {
                Toast.show({ type: 'success', text1: 'Success', text2: 'Bot termination command sent' });
                loadBots(); // Refresh the list
              } else {
                Toast.show({ type: 'error', text1: 'Error', text2: 'Failed to terminate bot' });
              }
            } catch (error) {
              Toast.show({ type: 'error', text1: 'Error', text2: 'Failed to terminate bot' });
            }
          },
        },
      ]
    );
  };

  const renderBot = ({ item }: { item: Bot }) => (
    <BotItem
      key={item.id}
      bot={item}
      onPress={() => handleBotPress(item)}
      onTerminate={() => handleTerminateBot(item)}
    />
  );

  const renderEmpty = () => (
    <View style={styles.emptyContainer}>
      <Ionicons name="hardware-chip-outline" size={80} color={COLORS.textMuted} />
      <Text style={styles.emptyTitle}>No Bots Connected</Text>
      <Text style={styles.emptySubtitle}>
        No bots are currently connected to the C2 server
      </Text>
      <TouchableOpacity style={styles.emptyButton} onPress={onRefresh}>
        <Text style={styles.emptyButtonText}>Refresh</Text>
      </TouchableOpacity>
    </View>
  );

  if (loading && bots.length === 0) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading Bots...</Text>
      </View>
    );
  }

  return (
    <View style={styles.container}>
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>Connected Bots</Text>
          <Text style={styles.headerSubtitle}>
            {filteredBots.length} bot{filteredBots.length !== 1 ? 's' : ''} connected
          </Text>
        </View>
        <NetworkStatusIndicator />
      </View>

      {/* Search Input */}
      <View style={styles.searchContainer}>
        <Ionicons name="search" size={20} color={COLORS.textSecondary} style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search bots by name, OS, or IP..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholderTextColor={COLORS.textMuted}
        />
      </View>

      {/* Offline Indicator */}
      {fromCache.bots && <OfflineIndicator visible={true} message="Bots from cache" />}

      {/* Stats */}
      <View style={styles.statsContainer}>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>
            {filteredBots.filter((bot) => bot.status === BOT_STATUSES.ACTIVE).length}
          </Text>
          <Text style={styles.statLabel}>Active</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>
            {filteredBots.filter((bot) => bot.status === 'inactive').length}
          </Text>
          <Text style={styles.statLabel}>Inactive</Text>
        </View>
        <View style={styles.statItem}>
          <Text style={styles.statValue}>
            {filteredBots.filter((bot) => bot.status === BOT_STATUSES.OFFLINE).length}
          </Text>
          <Text style={styles.statLabel}>Offline</Text>
        </View>
      </View>

      {/* Bots List */}
      <FlatList
        data={filteredBots}
        renderItem={renderBot}
        keyExtractor={(item) => item.id}
        contentContainerStyle={styles.listContainer}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} />}
        ListEmptyComponent={renderEmpty}
        showsVerticalScrollIndicator={false}
      />

      {/* Quick Actions */}
      <View style={styles.quickActions}>
        <TouchableOpacity
          style={styles.quickActionButton}
          onPress={() => (navigation as any).navigate('Commands', {})}
        >
          <Ionicons name="terminal" size={24} color={COLORS.primary} />
          <Text style={styles.quickActionText}>Send Command</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={styles.quickActionButton}
          onPress={() => (navigation as any).navigate('Payloads', {})}
        >
          <Ionicons name="nuclear" size={24} color={COLORS.primary} />
          <Text style={styles.quickActionText}>Generate Payload</Text>
        </TouchableOpacity>
      </View>
    </View>
  );
};

export default BotScreen;

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
  },
  loadingContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    backgroundColor: COLORS.background,
  },
  loadingText: {
    fontSize: FONT_SIZES.lg,
    color: COLORS.textSecondary,
    marginTop: SPACING.md,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.lg,
    backgroundColor: COLORS.surface,
    borderBottomWidth: 1,
    borderBottomColor: COLORS.border,
    ...SHADOWS.sm,
  },
  headerLeft: {
    flex: 1,
  },
  headerTitle: {
    fontSize: FONT_SIZES.xl,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  headerSubtitle: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
  },
  searchContainer: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    margin: SPACING.md,
    paddingHorizontal: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    ...SHADOWS.sm,
  },
  searchIcon: {
    marginRight: SPACING.sm,
  },
  searchInput: {
    flex: 1,
    fontSize: FONT_SIZES.md,
    color: COLORS.text,
  },
  statsContainer: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: COLORS.surface,
    margin: SPACING.md,
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    ...SHADOWS.sm,
  },
  statItem: {
    alignItems: 'center',
  },
  statValue: {
    fontSize: FONT_SIZES.xl,
    fontWeight: 'bold',
    color: COLORS.primary,
  },
  statLabel: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
  },
  listContainer: {
    paddingHorizontal: SPACING.md,
  },
  botItem: {
    backgroundColor: COLORS.surface,
    marginVertical: SPACING.xs,
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    ...SHADOWS.sm,
  },
  botIcon: {
    marginRight: SPACING.md,
  },
  botInfo: {
    flex: 1,
  },
  botHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: SPACING.xs,
  },
  botName: {
    fontSize: FONT_SIZES.lg,
    fontWeight: 'bold',
    color: COLORS.text,
  },
  statusBadge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: BORDER_RADIUS.sm,
    backgroundColor: COLORS.success,
  },
  statusText: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.surface,
    fontWeight: 'bold',
  },
  botDetails: {
    marginBottom: SPACING.sm,
  },
  botLastSeen: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginBottom: SPACING.xs,
  },
  capabilities: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    marginBottom: SPACING.sm,
  },
  capabilityTag: {
    backgroundColor: COLORS.primaryLight,
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: BORDER_RADIUS.sm,
    marginRight: SPACING.xs,
    marginBottom: SPACING.xs,
  },
  capabilityText: {
    fontSize: FONT_SIZES.xs,
    color: COLORS.surface,
  },
  terminateButton: {
    backgroundColor: COLORS.error,
    paddingHorizontal: SPACING.md,
    paddingVertical: SPACING.sm,
    borderRadius: BORDER_RADIUS.sm,
    alignSelf: 'flex-end',
  },
  emptyContainer: {
    flex: 1,
    justifyContent: 'center',
    alignItems: 'center',
    padding: SPACING.xl,
  },
  emptyTitle: {
    fontSize: FONT_SIZES.xl,
    fontWeight: 'bold',
    color: COLORS.text,
    marginBottom: SPACING.sm,
  },
  emptySubtitle: {
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
    textAlign: 'center',
    marginBottom: SPACING.lg,
  },
  emptyButton: {
    backgroundColor: COLORS.primary,
    paddingHorizontal: SPACING.lg,
    paddingVertical: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
  },
  emptyButtonText: {
    fontSize: FONT_SIZES.md,
    color: COLORS.surface,
    fontWeight: 'bold',
  },
  quickActions: {
    flexDirection: 'row',
    justifyContent: 'space-around',
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderTopWidth: 1,
    borderTopColor: COLORS.border,
  },
  quickActionButton: {
    alignItems: 'center',
    padding: SPACING.md,
  },
  quickActionText: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.primary,
    marginTop: SPACING.xs,
  },
});
