"use client"

import { useState } from "react"

export default function AlignmentTable() {
  const [timestamps, setTimestamps] = useState([
    { time: 0, action: "Carrots washed", action_type: "opening" },
    { time: 12.4, action: "Ab gajar daal do", action_type: "ingredient" },
    { time: 35.1, action: "Thoda aur bhuno", action_type: "action" },
    { time: 55.2, action: "Ab doodh daal do", action_type: "liquid" }
  ])

  return (
    <div className="p-6 max-w-2xl">
      <h3 className="text-xl font-bold mb-4">
        📋 Manual Alignment Table
      </h3>
      <p className="text-sm text-gray-600 mb-4">
        *Auto-Transcribe blocked by Org SCP policy. Manual timestamps entered below.
      </p>
      <table className="w-full table-auto border rounded border-gray-300">
        <thead>
          <tr className="bg-gray-100">
            <th className="border px-4 py-2">Time (s)</th>
            <th className="border px-4 py-2">Action</th>
            <th className="border px-4 py-2">Type</th>
          </tr>
        </thead>
        <tbody>
          {timestamps.map((ts, i) => (
            <tr key={i} className="border-b">
              <td className="border px-4 py-2">{ts.time}s</td>
              <td className="border px-4 py-2">{ts.action}</td>
              <td className="border px-4 py-2">{ts.action_type}</td>
            </tr>
          ))}
        </tbody>
      </table>
      <p className="mt-4 text-sm text-gray-500">
        *Timestamps entered manually since auto-Transcribe is unavailable on Free Tier
      </p>
    </div>
  )
}