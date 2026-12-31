import "dotenv/config";

import { NodeSDK } from "@opentelemetry/sdk-node";
import { getNodeAutoInstrumentations } from "@opentelemetry/auto-instrumentations-node";

import { OTLPMetricExporter } from "@opentelemetry/exporter-metrics-otlp-http";
import { PeriodicExportingMetricReader } from "@opentelemetry/sdk-metrics";

import { OTLPLogExporter } from "@opentelemetry/exporter-logs-otlp-http";
import { BatchLogRecordProcessor } from "@opentelemetry/sdk-logs";

if (process.env.NODE_ENV === "production") {
  const sdk = new NodeSDK({
    serviceName: process.env.OTEL_SERVICE_NAME ?? "tripnest-backend",

    metricReader: new PeriodicExportingMetricReader({
      exporter: new OTLPMetricExporter({
        url: `${process.env.OTEL_EXPORTER_OTLP_ENDPOINT}/v1/metrics`,
      }),
      exportIntervalMillis: 60000,
    }),

    logRecordProcessors: [
      new BatchLogRecordProcessor({
        exporter: new OTLPLogExporter({
          url: `${process.env.OTEL_EXPORTER_OTLP_ENDPOINT}/v1/logs`,
        }),
      }),
    ],

    instrumentations: [
      getNodeAutoInstrumentations({
        "@opentelemetry/instrumentation-winston": {
          enabled: true,
          disableLogSending: false,
        },
      }),
    ],
  });

  sdk.start();

  console.log("OpenTelemetry metrics and logs initialized");
} else {
  console.log("OpenTelemetry disabled in development");
}
