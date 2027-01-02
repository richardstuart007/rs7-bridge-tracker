import { NextResponse } from 'next/server'
import { countPartners } from '@/src/lib/actions/players'
import { logPipelineStep, resolvePipRunId } from '@/src/lib/actions/pipelineLog'
import { cronStart, cronEnd, cronFail } from '@/src/lib/actions/cronTrace'
import { PIPELINE_STEPS } from '@/src/lib/constants'

const ROUTE = 'build/partners'

//----------------------------------------------------------------------------------
//  run — reads the tpa_partners count via countPartners(), logs it as
//  pipeline step 3 under the day's current run_id, and returns { pairs } as JSON
//  (500 with { error } on failure)
//----------------------------------------------------------------------------------
async function run(): Promise<NextResponse> {
  await cronStart(ROUTE)
  const t0 = Date.now()
  try {
    const { pairs } = await countPartners()
    await logPipelineStep({
      run_id: await resolvePipRunId(false), step: PIPELINE_STEPS.partners, step_name: 'Build Partners',
      output_table: 'tpa_partners', output_recs: pairs,
      duration_ms: Date.now() - t0
    })
    await cronEnd(ROUTE, `${pairs} pairs`)
    return NextResponse.json({ pairs })
  } catch (err) {
    await cronFail(ROUTE, err)
    return NextResponse.json({ error: String(err) }, { status: 500 })
  }
}

//----------------------------------------------------------------------------------
//  GET — runs the Build Partners step
//----------------------------------------------------------------------------------
export async function GET()  { return run() }

//----------------------------------------------------------------------------------
//  POST — manual-trigger equivalent of GET
//----------------------------------------------------------------------------------
export async function POST() { return run() }
