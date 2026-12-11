//==============================================================================================
//  1) DESCRIPTION
//    nzbCors — CORS headers that let a page on nzbridge.co.nz (the AKBC bookmarklet, running
//    in the user's own browser tab) call this app's AKBC bookmarklet routes. Only NZB_ORIGIN is
//    allowed.
//
//    nzbCorsHeaders()   — the headers to add to every response of those routes
//    nzbCorsPreflight() — the reply to the browser's OPTIONS preflight
//
//  2) NOTES
//    Access-Control-Allow-Private-Network answers Chromium's private-network preflight (an
//    https public page calling http://localhost).
//==============================================================================================

import { NextResponse } from 'next/server'
import { NZB_ORIGIN } from '@/src/lib/constants'

//----------------------------------------------------------------------------------
//  nzbCorsHeaders — CORS response headers allowing NZB_ORIGIN
//  Returns: header name → value
//----------------------------------------------------------------------------------
export function nzbCorsHeaders(): Record<string, string> {
  const headers = {
    'Access-Control-Allow-Origin': NZB_ORIGIN,
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Access-Control-Allow-Private-Network': 'true',
    'Vary': 'Origin'
  }
  return headers
}

//----------------------------------------------------------------------------------
//  nzbCorsPreflight — 204 reply to an OPTIONS preflight, carrying nzbCorsHeaders
//  Returns: the response
//----------------------------------------------------------------------------------
export function nzbCorsPreflight(): NextResponse {
  const response = new NextResponse(null, { status: 204, headers: nzbCorsHeaders() })
  return response
}
