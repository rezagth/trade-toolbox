import { NextResponse } from "next/server"

// Simple test endpoint to verify price sources
export async function GET() {
  console.log("🧪 Testing price sources...")

  const results = {
    yahoo: { status: "testing", data: null, error: null },
    alphaVantage: { status: "testing", data: null, error: null },
    twelveData: { status: "testing", data: null, error: null },
  }

  // Test Yahoo Finance
  try {
    console.log("🔍 Testing Yahoo Finance...")
    const symbol = "EURUSD=X"
    const url = `https://query1.finance.yahoo.com/v8/finance/chart/${symbol}?interval=1m&range=1d`
    const res = await fetch(url, {
      headers: { "User-Agent": "Mozilla/5.0" },
      signal: AbortSignal.timeout(5000)
    })

    if (res.ok) {
      const data = await res.json()
      const result = data?.chart?.result?.[0]

      if (result?.meta && result?.indicators?.quote?.[0]) {
        const price = result.meta.regularMarketPrice
        results.yahoo.status = "success"
        results.yahoo.data = { price, symbol }
        console.log(`✅ Yahoo Finance: ${symbol} = ${price}`)
      } else {
        results.yahoo.status = "error"
        results.yahoo.error = "Invalid data format"
      }
    } else {
      results.yahoo.status = "error"
      results.yahoo.error = `HTTP ${res.status}`
    }
  } catch (err) {
    results.yahoo.status = "error"
    results.yahoo.error = err instanceof Error ? err.message : "Unknown error"
    console.warn("⚠️ Yahoo Finance test failed:", err)
  }

  // Test Alpha Vantage (only if API key exists)
  const alphaKey = process.env.ALPHA_VANTAGE_API_KEY
  if (alphaKey) {
    try {
      console.log("🔍 Testing Alpha Vantage...")
      const url = `https://www.alphavantage.co/query?function=FX_INTRADAY&from_symbol=EUR&to_symbol=USD&interval=1min&apikey=${alphaKey}`
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) })

      if (res.ok) {
        const data = await res.json()
        const timeSeries = data["Time Series FX (1min)"]

        if (timeSeries) {
          const timestamps = Object.keys(timeSeries).sort()
          const latest = timestamps[timestamps.length - 1]
          const latestData = timeSeries[latest]
          const price = latestData ? parseFloat(latestData["4. close"]) : 0

          results.alphaVantage.status = "success"
          results.alphaVantage.data = { price, symbol: "EURUSD", time: latest }
          console.log(`✅ Alpha Vantage: EURUSD = ${price}`)
        } else {
          results.alphaVantage.status = "error"
          results.alphaVantage.error = "No time series data"
        }
      } else {
        results.alphaVantage.status = "error"
        results.alphaVantage.error = `HTTP ${res.status}`
      }
    } catch (err) {
      results.alphaVantage.status = "error"
      results.alphaVantage.error = err instanceof Error ? err.message : "Unknown error"
      console.warn("⚠️ Alpha Vantage test failed:", err)
    }
  } else {
    results.alphaVantage.status = "skipped"
    results.alphaVantage.error = "No API key provided"
  }

  // Test TwelveData (only if API key exists)
  const twelveKey = process.env.TWELVEDATA_API_KEY
  if (twelveKey) {
    try {
      console.log("🔍 Testing TwelveData...")
      const url = `https://api.twelvedata.com/quote?symbol=EUR/USD&apikey=${twelveKey}`
      const res = await fetch(url, { signal: AbortSignal.timeout(5000) })

      if (res.ok) {
        const data = await res.json()

        if (data && !data.status && (data.close || data.price)) {
          const price = parseFloat(data.close || data.price)
          results.twelveData.status = "success"
          results.twelveData.data = { price, symbol: "EUR/USD" }
          console.log(`✅ TwelveData: EUR/USD = ${price}`)
        } else {
          results.twelveData.status = "error"
          results.twelveData.error = data.message || "Invalid response format"
        }
      } else {
        results.twelveData.status = "error"
        results.twelveData.error = `HTTP ${res.status}`
      }
    } catch (err) {
      results.twelveData.status = "error"
      results.twelveData.error = err instanceof Error ? err.message : "Unknown error"
      console.warn("⚠️ TwelveData test failed:", err)
    }
  } else {
    results.twelveData.status = "skipped"
    results.twelveData.error = "No API key provided"
  }

  const successCount = Object.values(results).filter(r => r.status === "success").length
  const summary = {
    totalSources: 3,
    successfulSources: successCount,
    status: successCount > 0 ? "operational" : "degraded",
    timestamp: new Date().toISOString()
  }

  console.log(`📊 Price test completed: ${successCount}/3 sources working`)

  return NextResponse.json({ summary, results })
}