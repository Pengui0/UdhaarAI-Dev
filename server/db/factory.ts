import type { SupabaseClient } from '@supabase/supabase-js';
import { DynamoRepository } from './dynamoRepo';
import { InMemoryRepository } from './inMemoryRepo';
import { SupabaseRepository } from './supabaseRepo';
import type { DataStoreMode, DataStoreRepository } from './types';

export function resolveDataStoreMode(rawMode = process.env.DATA_STORE): DataStoreMode {
  const normalized = rawMode?.trim().toLowerCase();
  if (!normalized || normalized === 'memory') return 'memory';
  if (normalized === 'supabase') return 'supabase';
  if (normalized === 'dynamodb') return 'dynamodb';
  console.warn(`Unknown DATA_STORE "${rawMode}"; defaulting to memory.`);
  return 'memory';
}

export function createDataStoreRepository(options: {
  rawMode?: string;
  supabaseAdmin?: SupabaseClient | null;
} = {}): DataStoreRepository {
  const mode = resolveDataStoreMode(options.rawMode);

  if (mode === 'supabase') {
    if (options.supabaseAdmin) {
      return new SupabaseRepository(options.supabaseAdmin);
    }
    console.warn('DATA_STORE=supabase requested but Supabase env vars are missing; falling back to memory.');
    return new InMemoryRepository();
  }

  if (mode === 'dynamodb') {
    return new DynamoRepository();
  }

  return new InMemoryRepository();
}
