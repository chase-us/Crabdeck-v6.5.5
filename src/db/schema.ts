import { relations } from 'drizzle-orm';
import {
  boolean,
  doublePrecision,
  integer,
  jsonb,
  pgTable,
  serial,
  text,
  timestamp,
} from 'drizzle-orm/pg-core';

export const users = pgTable('users', {
  id: serial('id').primaryKey(),
  uid: text('uid').notNull().unique(),
  email: text('email').notNull(),
  displayName: text('display_name'),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const jobReceipts = pgTable('job_receipts', {
  id: text('id').primaryKey(), // rcpt_<sha256_prefix>
  userId: integer('user_id').references(() => users.id),
  citizenId: text('citizen_id').notNull(),
  districtId: integer('district_id').notNull(),
  utcMinute: integer('utc_minute').notNull(),
  modelId: text('model_id').notNull(),
  promptHash: text('prompt_hash').notNull(),
  outputSummary: text('output_summary').notNull(),
  tokensUsed: integer('tokens_used').default(0).notNull(),
  latencyMs: integer('latency_ms').default(0).notNull(),
  costUsd: doublePrecision('cost_usd').default(0).notNull(),
  mmrLeafHash: text('mmr_leaf_hash').notNull(),
  verified: boolean('verified').default(true).notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const repairActions = pgTable('repair_actions', {
  id: text('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  incidentType: text('incident_type').notNull(),
  severity: integer('severity').default(0).notNull(),
  targetNode: text('target_node').notNull(),
  status: text('status').notNull(),
  mttrMs: integer('mttr_ms').default(0).notNull(),
  playbookYaml: text('playbook_yaml').notNull(),
  receiptId: text('receipt_id').references(() => jobReceipts.id),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const swarmRuns = pgTable('swarm_runs', {
  id: text('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  missionTitle: text('mission_title').notNull(),
  leadCitizenId: text('lead_citizen_id').notNull(),
  memberIds: jsonb('member_ids').$type<string[]>().notNull(),
  allocatedTokens: integer('allocated_tokens').notNull(),
  branchName: text('branch_name').notNull(),
  consensusScore: doublePrecision('consensus_score').notNull(),
  status: text('status').notNull(),
  commits: jsonb('commits').$type<Array<{ sha: string; author: string; message: string; filesChanged: number }>>().notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const redteamEvents = pgTable('redteam_events', {
  id: text('id').primaryKey(),
  userId: integer('user_id').references(() => users.id),
  vectorName: text('vector_name').notNull(),
  targetGuard: text('target_guard').notNull(),
  payloadSample: text('payload_sample').notNull(),
  blocked: boolean('blocked').notNull(),
  robustnessScore: doublePrecision('robustness_score').notNull(),
  severity: integer('severity').notNull(),
  createdAt: timestamp('created_at').defaultNow().notNull(),
});

export const usersRelations = relations(users, ({ many }) => ({
  jobReceipts: many(jobReceipts),
  repairActions: many(repairActions),
  swarmRuns: many(swarmRuns),
  redteamEvents: many(redteamEvents),
}));

export const jobReceiptsRelations = relations(jobReceipts, ({ one }) => ({
  operator: one(users, {
    fields: [jobReceipts.userId],
    references: [users.id],
  }),
}));

export const repairActionsRelations = relations(repairActions, ({ one }) => ({
  operator: one(users, {
    fields: [repairActions.userId],
    references: [users.id],
  }),
  receipt: one(jobReceipts, {
    fields: [repairActions.receiptId],
    references: [jobReceipts.id],
  }),
}));
