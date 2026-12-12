import { ComponentRef, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  FlatList,
  Keyboard,
  RefreshControl,
  ScrollView,
  Text,
  TextInput,
  TouchableOpacity,
  View,
} from 'react-native';
import { useRouter } from 'expo-router';
import { Ionicons } from '@expo/vector-icons';
import { SafeAreaView } from 'react-native-safe-area-context';
import { UserAvatar } from '../../../components/ui/UserAvatar';
import { supabase } from '../../../lib/supabase';
import { useAuthStore } from '../../../store/useAuthStore';
import { chatService } from '../../../services/chatService';
import { Profile } from '../../../types';

const MAX_RECENT = 8;

function getUserHandle(user: Profile): string {
  const raw = user.username?.trim() || user.email.split('@')[0] || 'user';
  return `@${raw.replace(/^@+/, '')}`;
}

function matchesProfile(user: Profile, rawQuery: string): boolean {
  const normalized = rawQuery.trim().toLowerCase().replace(/^@+/, '');
  if (!normalized) return true;

  const fullName = user.full_name.toLowerCase();
  const username = (user.username ?? '').toLowerCase();
  const email = user.email.toLowerCase();
  const emailHandle = (email.split('@')[0] ?? '').toLowerCase();

  return (
    fullName.includes(normalized) ||
    username.includes(normalized) ||
    emailHandle.includes(normalized) ||
    email.includes(normalized)
  );
}

function sanitizePostgrestLike(value: string): string {
  return value
    .replace(/[,()]/g, ' ')
    .replace(/[%_\\]/g, (ch) => `\\${ch}`)
    .trim();
}

export default function ContactsScreen() {
  const [discoverUsers, setDiscoverUsers] = useState<Profile[]>([]);
  const [remoteResults, setRemoteResults] = useState<Profile[]>([]);
  const [recentUsers, setRecentUsers] = useState<Profile[]>([]);
  const [searchQuery, setSearchQuery] = useState('');
  const [isSearchFocused, setIsSearchFocused] = useState(false);
  const [loadingDiscover, setLoadingDiscover] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [searchingRemote, setSearchingRemote] = useState(false);
  const [startingUserId, setStartingUserId] = useState<string | null>(null);

  const searchInputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const { session } = useAuthStore();
  const router = useRouter();

  const loadDiscoverUsers = useCallback(async () => {
    if (!session?.user) return;
    const { data, error } = await supabase
      .from('profiles')
      .select('*')
      .neq('id', session.user.id)
      .order('full_name', { ascending: true })
      .limit(50);

    if (!error && data) {
      setDiscoverUsers(data);
    }
    setLoadingDiscover(false);
    setRefreshing(false);
  }, [session]);

  useEffect(() => {
    loadDiscoverUsers();
  }, [loadDiscoverUsers]);

  const trimmedQuery = searchQuery.trim();
  const isSearchMode = trimmedQuery.length > 0;

  useEffect(() => {
    if (!session?.user) return;
    const clean = trimmedQuery.replace(/^@+/, '');
    if (!clean) {
      setRemoteResults([]);
      setSearchingRemote(false);
      return;
    }

    const safeLike = sanitizePostgrestLike(clean);
    if (!safeLike) {
      setRemoteResults([]);
      setSearchingRemote(false);
      return;
    }

    let cancelled = false;
    setSearchingRemote(true);

    const timer = setTimeout(async () => {
      const { data, error } = await supabase
        .from('profiles')
        .select('*')
        .neq('id', session.user.id)
        .or(`full_name.ilike.%${safeLike}%,email.ilike.%${safeLike}%`)
        .order('full_name', { ascending: true })
        .limit(30);

      if (!cancelled) {
        if (!error && data) {
          setRemoteResults(data);
        }
        setSearchingRemote(false);
      }
    }, 220);

    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [trimmedQuery, session]);

  const searchResults = useMemo(() => {
    if (!isSearchMode) return [];

    // Merge local discover profiles and server search results without duplicates
    const merged = new Map<string, Profile>();
    for (const u of discoverUsers) {
      if (matchesProfile(u, trimmedQuery)) {
        merged.set(u.id, u);
      }
    }
    for (const u of remoteResults) {
      if (matchesProfile(u, trimmedQuery)) {
        merged.set(u.id, u);
      }
    }
    return Array.from(merged.values());
  }, [isSearchMode, discoverUsers, remoteResults, trimmedQuery]);

  const startChat = async (otherUser: Profile, rememberSearch = false) => {
    if (!session?.user || startingUserId) return;

    if (rememberSearch) {
      setRecentUsers((prev) =>
        [otherUser, ...prev.filter((u) => u.id !== otherUser.id)].slice(0, MAX_RECENT)
      );
    }

    try {
      setStartingUserId(otherUser.id);
      const conversationId = await chatService.getOrCreateConversation(
        session.user.id,
        otherUser.id
      );
      router.push({
        pathname: '/chat/[id]',
        params: { id: conversationId, name: otherUser.full_name },
      });
    } catch (err: any) {
      Alert.alert('Unable to start chat', err?.message || 'Please try again.');
    } finally {
      setStartingUserId(null);
    }
  };

  const handleCancelSearch = () => {
    setSearchQuery('');
    setIsSearchFocused(false);
    Keyboard.dismiss();
  };

  const handleRefresh = () => {
    setRefreshing(true);
    loadDiscoverUsers();
  };

  const gridData = useMemo<Array<Profile | { id: string; isSpacer: true }>>(() => {
    if (discoverUsers.length % 2 === 1) {
      return [...discoverUsers, { id: '__grid-spacer__', isSpacer: true }];
    }
    return discoverUsers;
  }, [discoverUsers]);

  const renderDiscoverHeader = () => (
    <View>
      {recentUsers.length > 0 && (
        <View className="pt-4 pb-2">
          <View className="flex-row items-center justify-between px-4 mb-3">
            <Text className="text-sm font-bold uppercase tracking-wider text-gray-500">
              Recent
            </Text>
            <TouchableOpacity onPress={() => setRecentUsers([])}>
              <Text className="text-xs font-semibold text-blue-600">Clear all</Text>
            </TouchableOpacity>
          </View>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={{ paddingHorizontal: 16, gap: 14 }}
            keyboardShouldPersistTaps="handled"
          >
            {recentUsers.map((user) => (
              <View key={user.id} className="items-center w-16">
                <TouchableOpacity
                  onPress={() => startChat(user, true)}
                  className="items-center"
                >
                  <UserAvatar
                    name={user.full_name}
                    avatarUrl={user.avatar_url}
                    isOnline={user.is_online}
                    size="lg"
                  />
                  <Text
                    className="text-xs font-medium text-gray-800 mt-1.5 text-center"
                    numberOfLines={1}
                  >
                    {user.full_name.split(' ')[0]}
                  </Text>
                </TouchableOpacity>
                <TouchableOpacity
                  onPress={() =>
                    setRecentUsers((prev) => prev.filter((u) => u.id !== user.id))
                  }
                  accessibilityLabel={`Remove ${user.full_name} from recent`}
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                  className="absolute -top-1 -right-0.5 w-5 h-5 rounded-full bg-gray-200 items-center justify-center"
                >
                  <Ionicons name="close" size={12} color="#374151" />
                </TouchableOpacity>
              </View>
            ))}
          </ScrollView>
        </View>
      )}

      <View className="flex-row items-center justify-between px-4 pt-4 pb-3">
        <Text className="text-sm font-bold uppercase tracking-wider text-gray-500">
          Discover People
        </Text>
        <Text className="text-xs font-medium text-gray-400">
          {discoverUsers.length} {discoverUsers.length === 1 ? 'person' : 'people'}
        </Text>
      </View>
    </View>
  );

  return (
    <View className="flex-1 bg-white">
      {/* Fixed Explore/Search header */}
      <SafeAreaView edges={['top']} className="bg-white border-b border-gray-100">
        <View className="px-4 pt-2 pb-1.5 flex-row items-center justify-between">
          <Text className="text-2xl font-extrabold tracking-tight text-gray-900">
            Explore
          </Text>
          <Text className="text-xs font-medium text-gray-400">
            Find people on Kasad
          </Text>
        </View>

        <View className="flex-row items-center px-4 pb-3 pt-1">
          <View className="flex-1 flex-row items-center bg-gray-100 rounded-xl px-3.5 py-2 border border-gray-200/70">
            <Ionicons name="search" size={18} color="#6B7280" />
            <TextInput
              ref={searchInputRef}
              className="flex-1 ml-2.5 text-base text-gray-900 py-0.5"
              placeholder="Search name or @username"
              placeholderTextColor="#9CA3AF"
              value={searchQuery}
              onChangeText={setSearchQuery}
              onFocus={() => setIsSearchFocused(true)}
              onBlur={() => setIsSearchFocused(false)}
              returnKeyType="search"
              autoCapitalize="none"
              autoCorrect={false}
            />
            {searchingRemote ? (
              <ActivityIndicator size="small" color="#2563EB" className="ml-2" />
            ) : (
              searchQuery.length > 0 && (
                <TouchableOpacity
                  onPress={() => setSearchQuery('')}
                  accessibilityLabel="Clear search"
                  hitSlop={{ top: 6, bottom: 6, left: 6, right: 6 }}
                >
                  <Ionicons name="close-circle" size={18} color="#9CA3AF" />
                </TouchableOpacity>
              )
            )}
          </View>

          {(isSearchFocused || searchQuery.length > 0) && (
            <TouchableOpacity
              onPress={handleCancelSearch}
              className="ml-3 py-1.5"
            >
              <Text className="text-sm font-semibold text-blue-600">Cancel</Text>
            </TouchableOpacity>
          )}
        </View>
      </SafeAreaView>

      {isSearchMode ? (
        <FlatList
          key="search-list"
          data={searchResults}
          keyExtractor={(item) => item.id}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          ListEmptyComponent={
            searchingRemote ? undefined : (
              <View className="items-center justify-center pt-20 px-8">
                <View className="w-14 h-14 rounded-full bg-gray-100 items-center justify-center mb-3">
                  <Ionicons name="search-outline" size={26} color="#9CA3AF" />
                </View>
                <Text className="text-base font-semibold text-gray-900 text-center">
                  No results found
                </Text>
                <Text className="text-sm text-gray-500 text-center mt-1">
                  No one matched "{trimmedQuery}". Try another name or username.
                </Text>
              </View>
            )
          }
          renderItem={({ item }) => (
            <TouchableOpacity
              onPress={() => startChat(item, true)}
              disabled={startingUserId === item.id}
              className="flex-row items-center justify-between px-4 py-3 border-b border-gray-100 active:bg-gray-50"
            >
              <View className="flex-row items-center flex-1 mr-3">
                <UserAvatar
                  name={item.full_name}
                  avatarUrl={item.avatar_url}
                  isOnline={item.is_online}
                  size="md"
                />
                <View className="ml-3 flex-1">
                  <Text
                    className="text-base font-semibold text-gray-900"
                    numberOfLines={1}
                  >
                    {item.full_name}
                  </Text>
                  <Text className="text-sm text-gray-500" numberOfLines={1}>
                    {getUserHandle(item)}
                  </Text>
                </View>
              </View>

              <View className="bg-blue-50 border border-blue-100 px-3.5 py-1.5 rounded-full">
                <Text className="text-blue-600 text-xs font-semibold">
                  {startingUserId === item.id ? 'Opening...' : 'Message'}
                </Text>
              </View>
            </TouchableOpacity>
          )}
        />
      ) : loadingDiscover ? (
        <View className="flex-1 items-center justify-center">
          <ActivityIndicator size="small" color="#2563EB" />
        </View>
      ) : (
        <FlatList
          key="discover-grid"
          data={gridData}
          numColumns={2}
          keyExtractor={(item) => item.id}
          keyboardDismissMode="on-drag"
          keyboardShouldPersistTaps="handled"
          ListHeaderComponent={renderDiscoverHeader}
          columnWrapperStyle={{ gap: 12, paddingHorizontal: 16 }}
          contentContainerStyle={{ paddingBottom: 24 }}
          refreshControl={
            <RefreshControl
              refreshing={refreshing}
              onRefresh={handleRefresh}
              tintColor="#2563EB"
            />
          }
          ListEmptyComponent={
            <View className="items-center justify-center pt-16 px-8">
              <View className="w-14 h-14 rounded-full bg-blue-50 items-center justify-center mb-3">
                <Ionicons name="people-outline" size={26} color="#2563EB" />
              </View>
              <Text className="text-base font-semibold text-gray-900 text-center">
                No people to discover yet
              </Text>
              <Text className="text-sm text-gray-500 text-center mt-1">
                Pull down to refresh when new users join Kasad.
              </Text>
            </View>
          }
          renderItem={({ item }) => {
            if ('isSpacer' in item) {
              return <View className="flex-1" />;
            }
            return (
              <View className="flex-1 bg-gray-50 border border-gray-100 rounded-2xl p-4 mb-3 items-center">
                <UserAvatar
                  name={item.full_name}
                  avatarUrl={item.avatar_url}
                  isOnline={item.is_online}
                  size="xl"
                />
                <Text
                  className="text-base font-semibold text-gray-900 mt-3 text-center"
                  numberOfLines={1}
                >
                  {item.full_name}
                </Text>
                <Text
                  className="text-xs text-gray-500 mt-0.5 text-center"
                  numberOfLines={1}
                >
                  {getUserHandle(item)}
                </Text>

                <TouchableOpacity
                  onPress={() => startChat(item, false)}
                  disabled={startingUserId === item.id}
                  className="w-full bg-blue-600 py-2 rounded-full items-center mt-3.5 active:bg-blue-700"
                >
                  <Text className="text-white text-xs font-semibold">
                    {startingUserId === item.id ? 'Opening...' : 'Message'}
                  </Text>
                </TouchableOpacity>
              </View>
            );
          }}
        />
      )}
    </View>
  );
}
