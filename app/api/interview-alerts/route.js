import { NextResponse } from "next/server";
import { requireCapability } from "@/lib/auth";
import { prisma, currentAgency } from "@/lib/prisma";
import { activeInterview } from "@/lib/interviewReminder.mjs";

export const dynamic = "force-dynamic";

export async function GET() {
  const gate = await requireCapability("interview.read");
  if (!gate.ok) return gate.response;
  const id = gate.user.id;
  const now = Date.now();
  // Look ahead one poll interval so the browser can recheck at the hour mark.
  const rows = await prisma.interview.findMany({
    where: {
      scheduledAt: { gt: new Date(now), lte: new Date(now + 3660000) },
      OR: [{candidate:{ownerId:id}}, {candidate:{ownerId:null}, createdById:id}]
    },
    select: {
      id:true, scheduledAt:true, attended:true, outcome:true, mode:true, flow:true,
      candidate:{select:{name:true,phone:true}},
      requirement:{select:{designation:true,client:{select:{name:true}}}}
    },
    orderBy:{scheduledAt:"asc"}
  });
  const alerts = [];
  let delay = 60000;
  for (const row of rows) {
    if (!activeInterview(row, now)) continue;
    const remaining = row.scheduledAt.getTime() - now;
    if (remaining > 3600000) {
      delay = Math.min(delay, remaining - 3600000);
      continue;
    }
    delay = Math.min(delay, remaining);
    alerts.push({
      id:row.id, scheduledAt:row.scheduledAt, mode:row.mode,
      candidate:row.candidate, flow:{fields:{mobile:row.flow?.fields?.mobile}},
      requirement:{designation:row.requirement.designation,clientName:row.requirement.client?.name},
      minutes:Math.ceil(remaining/60000)
    });
  }
  return NextResponse.json({account:currentAgency()+"."+id, alerts, delay},
    {headers:{"Cache-Control":"private, no-store"}});
}
