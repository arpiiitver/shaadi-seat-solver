import { SFNClient, StartSyncExecutionCommand } from '@aws-sdk/client-sfn';
import { DynamoDBClient, QueryCommand } from '@aws-sdk/client-dynamodb';
import type { APIGatewayProxyEventV2, APIGatewayProxyResultV2 } from 'aws-lambda';

const sfn = new SFNClient({});
const ddb = new DynamoDBClient({});
const json = (statusCode: number, body: unknown): APIGatewayProxyResultV2 => ({
  statusCode,
  headers: { 'content-type': 'application/json' },
  body: JSON.stringify(body),
});

/**
 * HTTP entry point.
 *  POST /solve   { mode: 'solve' | 'repair', problem, basePlan? }
 *       -> runs the Express state machine synchronously and returns the plan
 *  GET  /plans/{eventId} -> version history saved by the workflow in DynamoDB
 */
export const handler = async (event: APIGatewayProxyEventV2): Promise<APIGatewayProxyResultV2> => {
  const route = `${event.requestContext.http.method} ${event.rawPath}`;
  try {
    if (event.requestContext.http.method === 'GET' && event.rawPath.startsWith('/plans/')) {
      const eventId = decodeURIComponent(event.rawPath.slice('/plans/'.length));
      const res = await ddb.send(new QueryCommand({
        TableName: process.env.PLANS_TABLE,
        KeyConditionExpression: 'eventId = :e',
        ExpressionAttributeValues: { ':e': { S: eventId } },
        ProjectionExpression: '#e, #v, #m, #x',
        ExpressionAttributeNames: { '#e': 'eventId', '#v': 'version', '#m': 'mode', '#x': 'metrics' },
        ScanIndexForward: false,
        Limit: 20,
      }));
      return json(200, {
        versions: (res.Items ?? []).map((i) => ({
          version: i.version?.S, mode: i.mode?.S, metrics: i.metrics?.S ? JSON.parse(i.metrics.S) : undefined,
        })),
      });
    }

    if (event.requestContext.http.method === 'POST' && event.rawPath === '/solve') {
      const body = JSON.parse(event.isBase64Encoded ? Buffer.from(event.body ?? '', 'base64').toString() : event.body ?? '{}');
      const input = {
        mode: body.mode === 'repair' ? 'repair' : 'solve',
        eventId: String(body.problem?.eventId ?? 'event'),
        problem: body.problem,
        basePlan: body.basePlan,
        trace: [],
      };
      const t = Date.now();
      const exec = await sfn.send(new StartSyncExecutionCommand({
        stateMachineArn: process.env.STATE_MACHINE_ARN,
        name: `${input.mode}-${input.eventId}-${t}`.replace(/[^a-zA-Z0-9-_]/g, '-').slice(0, 80),
        input: JSON.stringify(input),
      }));
      const totalMs = Date.now() - t;
      if (exec.status !== 'SUCCEEDED') {
        let message = exec.cause ?? exec.error ?? 'Workflow failed';
        try { message = JSON.parse(exec.cause ?? '').errorMessage ?? message; } catch { /* keep raw */ }
        return json(exec.error === 'ValidationError' ? 400 : 500, { error: exec.error, message, executionArn: exec.executionArn });
      }
      const out = JSON.parse(exec.output ?? '{}');
      return json(200, {
        plan: out.plan,
        trace: out.trace,
        workflow: {
          executionArn: exec.executionArn,
          stateMachineArn: process.env.STATE_MACHINE_ARN,
          totalMs,
          region: process.env.AWS_REGION,
          savedVersion: out.record?.version,
        },
      });
    }
    return json(404, { error: 'NotFound', message: `No route ${route}` });
  } catch (err) {
    console.error(err);
    return json(500, { error: 'InternalError', message: (err as Error).message });
  }
};
