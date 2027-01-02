import { NZB_ORIGIN } from '@/src/lib/constants'

//----------------------------------------------------------------------------------
//  nzbSessionUrl — the address of a session's results page on nzbridge
//----------------------------------------------------------------------------------
export function nzbSessionUrl(run_id: number | string): string {
  const url = `${NZB_ORIGIN}/results.html?run_id=${run_id}`
  return url
}
