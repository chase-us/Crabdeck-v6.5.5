import { desc, eq } from 'drizzle-orm';
import { db } from './index.ts';
import { jobReceipts, redteamEvents, repairActions, swarmRuns, users } from './schema.ts';

export async function getOrCreateUser(uid: string, email: string, displayName?: string | null) {
  try {
    const result = await db
      .insert(users)
      .values({ uid, email, displayName: displayName ?? null })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, displayName: displayName ?? null },
      })
      .returning();
    return result[0];
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listUserReceipts(uid: string, maxRows = 50) {
  try {
    return await db
      .select({
        id: jobReceipts.id,
        citizenId: jobReceipts.citizenId,
        districtId: jobReceipts.districtId,
        utcMinute: jobReceipts.utcMinute,
        modelId: jobReceipts.modelId,
        outputSummary: jobReceipts.outputSummary,
        tokensUsed: jobReceipts.tokensUsed,
        latencyMs: jobReceipts.latencyMs,
        costUsd: jobReceipts.costUsd,
        mmrLeafHash: jobReceipts.mmrLeafHash,
        verified: jobReceipts.verified,
        createdAt: jobReceipts.createdAt,
      })
      .from(jobReceipts)
      .innerJoin(users, eq(jobReceipts.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(jobReceipts.createdAt))
      .limit(maxRows);
  } catch (error) {
    console.error('Database listUserReceipts failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function recordJobReceipt(
  uid: string,
  email: string,
  payload: {
    id: string;
    citizenId: string;
    districtId: number;
    utcMinute: number;
    modelId: string;
    promptHash: string;
    outputSummary: string;
    tokensUsed: number;
    latencyMs: number;
    costUsd: number;
    mmrLeafHash: string;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const [inserted] = await db
      .insert(jobReceipts)
      .values({
        ...payload,
        userId: user.id,
        verified: true,
      })
      .onConflictDoNothing()
      .returning();
    return inserted ?? null;
  } catch (error) {
    console.error('Database recordJobReceipt failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function recordRepairAction(
  uid: string,
  email: string,
  payload: {
    id: string;
    incidentType: string;
    severity: number;
    targetNode: string;
    status: string;
    mttrMs: number;
    playbookYaml: string;
    receiptId?: string | null;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const [inserted] = await db
      .insert(repairActions)
      .values({
        id: payload.id,
        userId: user.id,
        incidentType: payload.incidentType,
        severity: payload.severity,
        targetNode: payload.targetNode,
        status: payload.status,
        mttrMs: payload.mttrMs,
        playbookYaml: payload.playbookYaml,
        receiptId: payload.receiptId ?? null,
      })
      .onConflictDoNothing()
      .returning();
    return inserted ?? null;
  } catch (error) {
    console.error('Database recordRepairAction failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function listUserSwarms(uid: string, maxRows = 25) {
  try {
    return await db
      .select({
        id: swarmRuns.id,
        missionTitle: swarmRuns.missionTitle,
        leadCitizenId: swarmRuns.leadCitizenId,
        memberIds: swarmRuns.memberIds,
        allocatedTokens: swarmRuns.allocatedTokens,
        branchName: swarmRuns.branchName,
        consensusScore: swarmRuns.consensusScore,
        status: swarmRuns.status,
        commits: swarmRuns.commits,
        createdAt: swarmRuns.createdAt,
      })
      .from(swarmRuns)
      .innerJoin(users, eq(swarmRuns.userId, users.id))
      .where(eq(users.uid, uid))
      .orderBy(desc(swarmRuns.createdAt))
      .limit(maxRows);
  } catch (error) {
    console.error('Database listUserSwarms failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function recordSwarmRun(
  uid: string,
  email: string,
  payload: {
    id: string;
    missionTitle: string;
    leadCitizenId: string;
    memberIds: string[];
    allocatedTokens: number;
    branchName: string;
    consensusScore: number;
    status: string;
    commits: Array<{ sha: string; author: string; message: string; filesChanged: number }>;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const [inserted] = await db
      .insert(swarmRuns)
      .values({
        ...payload,
        userId: user.id,
      })
      .onConflictDoNothing()
      .returning();
    return inserted ?? null;
  } catch (error) {
    console.error('Database recordSwarmRun failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}

export async function recordRedteamEvent(
  uid: string,
  email: string,
  payload: {
    id: string;
    vectorName: string;
    targetGuard: string;
    payloadSample: string;
    blocked: boolean;
    robustnessScore: number;
    severity: number;
  }
) {
  try {
    const user = await getOrCreateUser(uid, email);
    const [inserted] = await db
      .insert(redteamEvents)
      .values({
        ...payload,
        userId: user.id,
      })
      .onConflictDoNothing()
      .returning();
    return inserted ?? null;
  } catch (error) {
    console.error('Database recordRedteamEvent failed:', error);
    throw new Error('Database query failed. Please try again later.', { cause: error });
  }
}
