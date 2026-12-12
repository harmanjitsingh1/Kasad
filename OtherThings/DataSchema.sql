-- 1. Profiles table (linked to Supabase Auth)
create table public.profiles (
  id uuid references auth.users on delete cascade primary key,
  email text not null,
  full_name text not null,
  avatar_url text,
  is_online boolean default false,
  last_seen timestamptz default now(),
  push_token text
);

-- 2. Conversations table (1-on-1 chats)
create table public.conversations (
  id uuid default gen_random_uuid() primary key,
  user1_id uuid references public.profiles(id) not null,
  user2_id uuid references public.profiles(id) not null,
  last_message text,
  last_message_at timestamptz default now(),
  unique(user1_id, user2_id)
);

-- 3. Messages table
create table public.messages (
  id uuid default gen_random_uuid() primary key,
  conversation_id uuid references public.conversations(id) on delete cascade not null,
  sender_id uuid references public.profiles(id) not null,
  content text not null,
  is_delivered boolean default false,
  is_read boolean default false,
  reply_to_id uuid references public.messages(id) on delete set null,
  created_at timestamptz default now()
);

-- 4. Enable Realtime for messages and conversations
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.conversations;

-- 5. Auto-create profile when user signs up
create or replace function public.handle_new_user()
returns trigger as $$
begin
  insert into public.profiles (id, email, full_name)
  values (new.id, new.email, coalesce(new.raw_user_meta_data->>'full_name', split_part(new.email, '@', 1)));
  return new;
end;
$$ language plpgsql security definer;

create trigger on_auth_user_created
  after insert on auth.users
  for each row execute procedure public.handle_new_user();

-- 6. Basic Row Level Security (RLS)
alter table public.profiles enable row level security;
alter table public.conversations enable row level security;
alter table public.messages enable row level security;

create policy "Public profiles are viewable by logged-in users"
  on public.profiles for select using (auth.role() = 'authenticated');
create policy "Users can update own profile"
  on public.profiles for update using (auth.uid() = id);

create policy "Users can view their conversations"
  on public.conversations for select using (auth.uid() = user1_id or auth.uid() = user2_id);
create policy "Users can create conversations"
  on public.conversations for insert with check (auth.uid() = user1_id or auth.uid() = user2_id);
create policy "Users can update their conversations"
  on public.conversations for update using (auth.uid() = user1_id or auth.uid() = user2_id);

create policy "Users can view messages in their chats"
  on public.messages for select using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
    )
  );
create policy "Users can insert messages in their chats"
  on public.messages for insert with check (auth.uid() = sender_id);
create policy "Users can update messages in their chats"
  on public.messages for update using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id and (c.user1_id = auth.uid() or c.user2_id = auth.uid())
    )
  );