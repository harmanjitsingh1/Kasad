// import '../../global.css';
import { Ionicons } from '@expo/vector-icons';
import { Tabs } from 'expo-router';
import KasadLogo from '../../components/ui/KasadLogo';

export default function TabsLayout() {
  return (
    <Tabs screenOptions={{ tabBarActiveTintColor: '#2563EB', headerTitleStyle: { fontWeight: '700' } }}>
      <Tabs.Screen
        name="chats"
        options={{
          title: 'Chats',
          headerTitle: () => <KasadLogo size={32} />,
          tabBarIcon: ({ color, size }) => <Ionicons name="chatbubbles" size={size} color={typeof color === 'string' ? color : undefined} />,
        }}
      />
      <Tabs.Screen
        name="contacts"
        options={{
          title: 'People',
          tabBarIcon: ({ color, size }) => <Ionicons name="people" size={size} color={typeof color === 'string' ? color : undefined} />,
        }}
      />
      <Tabs.Screen
        name="profile"
        options={{
          title: 'Profile',
          tabBarIcon: ({ color, size }) => <Ionicons name="person" size={size} color={typeof color === 'string' ? color : undefined} />,
        }}
      />
    </Tabs>
  );
}