// Dashboard Screen Component

import React, { useState, useEffect, useCallback, FC } from 'react';
import {
  View,
  Text,
  StyleSheet,
  ScrollView,
  RefreshControl,
  Alert,
  ActivityIndicator,
  TouchableOpacity,
} from 'react-native';
import { Ionicons } from '@expo/vector-icons';
import * as NetInfo from '@react-native-community/netinfo'; // For connectivity
import Toast from 'react-native-toast-message'; // For toasts
import { useNavigation } from '@react-navigation/native'; // For navigation

// Import auth context
import { useAuth } from '../contexts/AuthContext';

// Import services and types (assumed to exist)
import apiService from '../services/api';
import offlineManager from '../services/offline';
import { ServerStats, Bot, Command, Target, Campaign } from '../types';
import {
  COLORS,
  SPACING,
  FONT_SIZES,
  BORDER_RADIUS,
  SHADOWS,
  REFRESH_INTERVALS,
  API_ENDPOINTS,
  ERROR_MESSAGES,
  SUCCESS_MESSAGES,
  SCREEN_NAMES,
  BOT_STATUSES,
} from '../constants';

// Import components (assumed to exist; placeholders if needed)
import NetworkStatusIndicator from '../components/common/NetworkStatusIndicator';
import OfflineIndicator from '../components/common/OfflineIndicator';

// Types (if ../types/index.ts missing, add these there)
interface StatCardProps {
  title: string;
  value: string | number;
  icon: keyof typeof Ionicons.glyphMap;
  color?: string;
}

interface RecentItemProps {
  item: any;
  type: string;
}

export const DashboardScreen: FC = () => {
  const navigation = useNavigation();
  const { token } = useAuth(); // From AuthContext
  const [stats, setStats] = useState<ServerStats | null>(null);
  const [recentBots, setRecentBots] = useState<Bot[]>([]);
  const [recentCommands, setRecentCommands] = useState<Command[]>([]);
  const [recentTargets, setRecentTargets] = useState<Target[]>([]);
  const [recentCampaigns, setRecentCampaigns] = useState<Campaign[]>([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [fromCache, setFromCache] = useState({
    stats: false,
    bots: false,
    commands: false,
    targets: false,
    campaigns: false,
  });

  useEffect(() => {
    if (!token) {
      Alert.alert('Auth Error', ERROR_MESSAGES.AUTH_ERROR);
      (navigation as any).navigate(SCREEN_NAMES.LOGIN, {});
      return;
    }
    loadDashboardData();

    // Set up auto-refresh (only if online)
    const interval = setInterval(async () => {
      const netInfo = await NetInfo.fetch();
      if (netInfo.isConnected) {
        loadDashboardData();
      }
    }, REFRESH_INTERVALS.DASHBOARD);

    return () => clearInterval(interval);
  }, [token]);

  const loadDashboardData = async () => {
    try {
      setLoading(true);

      // Check connectivity first
      const netInfo = await NetInfo.fetch();
      if (!netInfo.isConnected) {
        Toast.show({ type: 'warning', text1: 'Offline', text2: ERROR_MESSAGES.NETWORK_ERROR });
        // Load from offline cache
        const cachedStats = await offlineManager.getCachedStats(); // Assumed method
        if (cachedStats) setStats(cachedStats);
        setLoading(false);
        return;
      }

      // Load all dashboard data in parallel using offline-aware methods (pass token for auth)
      const [statsResult, botsResult, commandsResult, targetsResult, campaignsResult] = await Promise.all([
        apiService.getStatsOfflineAware(token || undefined), 
        apiService.getBotsOfflineAware(token || undefined),
        apiService.getCommandsOfflineAware(token || undefined),
        apiService.getTargetsOfflineAware(token || undefined),
        apiService.getCampaignsOfflineAware(token || undefined),
      ]);

      // Updated stats handling (applied diff: null-safe + simplified cache)
      if (statsResult.success) {
        setStats(statsResult.data || null);
        setFromCache(prev => ({ ...prev, stats: false }));
      }

      if (botsResult.success) {
        setRecentBots(botsResult.data?.slice(0, 5) || []);
        setFromCache(prev => ({ ...prev, bots: botsResult.fromCache || false }));
      }

      if (commandsResult.success) {
        // Transform tasks to commands format for display (safer JSON.parse)
        const tasks = commandsResult.data || [];
        const commands: Command[] = tasks.map((task: any) => {
          let args: any = undefined;
          if (task.args) {
            try {
              args = typeof task.args === 'string' ? JSON.parse(task.args) : task.args;
            } catch (e) {
              console.warn('Failed to parse command args:', e);
            }
          }
          return {
            id: task.id,
            bot_id: task.bot_id,
            command: task.command,
            args,
            timestamp: task.created_at || task.timestamp,
            status: task.status,
            result: task.result,
          };
        });
        setRecentCommands(commands.slice(0, 5));
        setFromCache(prev => ({ ...prev, commands: commandsResult.fromCache || false }));
      }

      if (targetsResult.success) {
        setRecentTargets(targetsResult.data?.slice(0, 5) || []);
        setFromCache(prev => ({ ...prev, targets: targetsResult.fromCache || false }));
      }

      if (campaignsResult.success) {
        setRecentCampaigns(campaignsResult.data?.slice(0, 5) || []);
        setFromCache(prev => ({ ...prev, campaigns: campaignsResult.fromCache || false }));
      }

    } catch (error) {
      console.error('Failed to load dashboard data:', error);
      Toast.show({ type: 'error', text1: 'Error', text2: ERROR_MESSAGES.UNKNOWN_ERROR });
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  };

  const onRefresh = useCallback(() => {
    setRefreshing(true);
    loadDashboardData().finally(() => {
      Toast.show({ type: 'success', text1: 'Refreshed', text2: SUCCESS_MESSAGES.SETTINGS_UPDATED });
    });
  }, []);

  const getStatusColor = (status: string) => {
    switch (status.toLowerCase()) {
      case BOT_STATUSES.ACTIVE:
      case 'completed':
        return COLORS.success;
      case 'pending':
      case 'running':
        return COLORS.warning;
      case 'failed':
      case BOT_STATUSES.OFFLINE:
        return COLORS.error;
      default:
        return COLORS.info;
    }
  };

  const StatCard: FC<StatCardProps> = ({ title, value, icon, color = COLORS.primary }) => (
    <View style={[styles.statCard, { borderLeftColor: color }]}>
      <View style={styles.statIcon}>
        <Ionicons name={icon} size={24} color={color} />
      </View>
      <View style={styles.statContent}>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statTitle}>{title}</Text>
      </View>
    </View>
  );

  const RecentItem: FC<RecentItemProps> = ({ item, type }) => {
    let title = '';
    let subtitle = '';
    let status = '';
    let icon: keyof typeof Ionicons.glyphMap = 'help-circle';

    switch (type) {
      case 'bot':
        title = item.hostname || item.id;
        subtitle = `${item.os_info} - ${item.ip_address}`; // ASCII-safe: No '•'
        status = item.status;
        icon = 'hardware-chip';
        break;
      case 'command':
        title = item.command;
        subtitle = `Bot: ${item.bot_id.slice(0, 8)}...`;
        status = item.status;
        icon = 'terminal';
        break;
      case 'target':
        title = item.ip_address;
        subtitle = item.hostname || 'Unknown hostname';
        status = item.status;
        icon = 'locate';
        break;
      case 'campaign':
        title = item.name;
        subtitle = `${item.targets_discovered} targets - ${item.success_rate}% success`; // ASCII-safe: No '•'
        status = item.status;
        icon = 'rocket';
        break;
    }

    const handlePress = () => {
      // Navigate based on type (example)
      if (type === 'bot') {
        (navigation as any).navigate(SCREEN_NAMES.BOT_DETAILS, { botId: item.id });
      }
      // Add more cases (e.g., if (type === 'command') navigate to commands detail)
    };

    return (
      <TouchableOpacity style={styles.recentItem} onPress={handlePress}>
        <View style={styles.recentIcon}>
          <Ionicons name={icon} size={20} color={COLORS.primary} />
        </View>
        <View style={styles.recentContent}>
          <Text style={styles.recentTitle} numberOfLines={1}>{title}</Text>
          <Text style={styles.recentSubtitle} numberOfLines={1}>{subtitle}</Text>
        </View>
        <View style={[styles.statusBadge, { backgroundColor: getStatusColor(status) }]}>
          <Text style={styles.statusText}>{status}</Text>
        </View>
      </TouchableOpacity>
    );
  };

  if (loading && !stats) {
    return (
      <View style={styles.loadingContainer}>
        <ActivityIndicator size="large" color={COLORS.primary} />
        <Text style={styles.loadingText}>Loading Dashboard...</Text>
      </View>
    );
  }

  return (
    <ScrollView
      style={styles.container}
      refreshControl={
        <RefreshControl refreshing={refreshing} onRefresh={onRefresh} />
      }
    >
      {/* Header */}
      <View style={styles.header}>
        <View style={styles.headerLeft}>
          <Text style={styles.headerTitle}>PhantomNet C2 Dashboard</Text>
          <Text style={styles.headerSubtitle}>
            {new Date().toLocaleString()}
          </Text>
        </View>
        <NetworkStatusIndicator />
      </View>

      {/* Offline Indicators */}
      <View style={styles.offlineIndicators}>
        {fromCache.stats && <OfflineIndicator visible={true} message="Stats from cache" />}
        {fromCache.bots && <OfflineIndicator visible={true} message="Bots from cache" />}
        {fromCache.commands && <OfflineIndicator visible={true} message="Commands from cache" />}
        {fromCache.targets && <OfflineIndicator visible={true} message="Targets from cache" />}
        {fromCache.campaigns && <OfflineIndicator visible={true} message="Campaigns from cache" />}
      </View>

      {/* Statistics Cards */}
      {stats && (
        <View style={styles.statsContainer}>
          <StatCard
            title="Total Bots"
            value={stats.total_bots}
            icon="hardware-chip"
            color={COLORS.primary}
          />
          <StatCard
            title="Active Bots"
            value={stats.active_bots}
            icon="wifi"
            color={COLORS.success}
          />
          <StatCard
            title="Discovered Targets"
            value={stats.total_targets}
            icon="locate"
            color={COLORS.warning}
          />
          <StatCard
            title="Active Campaigns"
            value={stats.active_campaigns}
            icon="rocket"
            color={COLORS.info}
          />
          <StatCard
            title="Generated Payloads"
            value={stats.total_payloads}
            icon="nuclear"
            color={COLORS.secondary}
          />
          <StatCard
            title="Total Tasks"
            value={stats.total_tasks}
            icon="list"
            color={COLORS.accent}
          />
        </View>
      )}

      {/* Recent Activity Sections */}
      {recentBots.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Bots</Text>
          {recentBots.map((bot) => (
            <RecentItem key={bot.id} item={bot} type="bot" />
          ))}
        </View>
      )}

      {recentCommands.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Commands</Text>
          {recentCommands.map((command) => (
            <RecentItem key={command.id} item={command} type="command" />
          ))}
        </View>
      )}

      {recentTargets.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Targets</Text>
          {recentTargets.map((target) => (
            <RecentItem key={target.id} item={target} type="target" />
          ))}
        </View>
      )}

      {recentCampaigns.length > 0 && (
        <View style={styles.section}>
          <Text style={styles.sectionTitle}>Recent Campaigns</Text>
          {recentCampaigns.map((campaign) => (
            <RecentItem key={campaign.id} item={campaign} type="campaign" />
          ))}
        </View>
      )}
    </ScrollView>
  );
};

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
    marginTop: SPACING.md,
    fontSize: FONT_SIZES.md,
    color: COLORS.textSecondary,
  },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: SPACING.lg,
    backgroundColor: COLORS.surface,
    ...SHADOWS.small,
  },
  headerLeft: {
    flex: 1,
  },
  headerTitle: {
    fontSize: FONT_SIZES.xl,
    fontWeight: 'bold',
    color: COLORS.textPrimary,
  },
  headerSubtitle: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
  },
  offlineIndicators: {
    padding: SPACING.md,
  },
  statsContainer: {
    padding: SPACING.md,
    gap: SPACING.md,
  },
  statCard: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    borderLeftWidth: 4,
    ...SHADOWS.small,
  },
  statIcon: {
    marginRight: SPACING.md,
  },
  statContent: {
    flex: 1,
  },
  statValue: {
    fontSize: FONT_SIZES.xl,
    fontWeight: 'bold',
    color: COLORS.textPrimary,
  },
  statTitle: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
  },
  section: {
    padding: SPACING.md,
  },
  sectionTitle: {
    fontSize: FONT_SIZES.lg,
    fontWeight: 'bold',
    color: COLORS.textPrimary,
    marginBottom: SPACING.md,
  },
  recentItem: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: COLORS.surface,
    padding: SPACING.md,
    borderRadius: BORDER_RADIUS.md,
    marginBottom: SPACING.sm,
    ...SHADOWS.small,
  },
  recentIcon: {
    marginRight: SPACING.md,
  },
  recentContent: {
    flex: 1,
  },
  recentTitle: {
    fontSize: FONT_SIZES.md,
    fontWeight: '600',
    color: COLORS.textPrimary,
  },
  recentSubtitle: {
    fontSize: FONT_SIZES.sm,
    color: COLORS.textSecondary,
    marginTop: SPACING.xs,
  },
  statusBadge: {
    paddingHorizontal: SPACING.sm,
    paddingVertical: SPACING.xs,
    borderRadius: BORDER_RADIUS.sm,
  },
  statusText: {
    fontSize: FONT_SIZES.xs,
    fontWeight: '600',
    color: COLORS.surface,
  },
});

export default DashboardScreen;
