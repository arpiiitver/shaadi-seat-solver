import { defineBackend } from '@aws-amplify/backend';
import { Duration, RemovalPolicy, Stack } from 'aws-cdk-lib';
import * as dynamodb from 'aws-cdk-lib/aws-dynamodb';
import * as logs from 'aws-cdk-lib/aws-logs';
import * as sfn from 'aws-cdk-lib/aws-stepfunctions';
import * as tasks from 'aws-cdk-lib/aws-stepfunctions-tasks';
import { CorsHttpMethod, HttpApi, HttpMethod } from 'aws-cdk-lib/aws-apigatewayv2';
import { HttpLambdaIntegration } from 'aws-cdk-lib/aws-apigatewayv2-integrations';
import { apiFn } from './functions/api/resource';
import { explainFn } from './functions/explain/resource';
import { repairFn } from './functions/repair/resource';
import { solveFn } from './functions/solve/resource';
import { validateFn } from './functions/validate/resource';

/**
 * Shaadi Seating Solver backend (AWS Amplify Gen 2).
 *
 *   Browser ──HTTP API──▶ api Lambda ──StartSyncExecution──▶ Step Functions (Express)
 *
 *   Validate ─▶ Mode? ─┬─ solve ──▶ Solve  ─┬─▶ Explain ─▶ Save plan (DynamoDB)
 *                      └─ repair ─▶ Repair ─┘
 */
const backend = defineBackend({ validateFn, solveFn, repairFn, explainFn, apiFn });

// Everything lives in the functions' stack to avoid cross-stack cycles
// (the api Lambda needs the state machine ARN; the state machine needs the Lambdas).
const stack = Stack.of(backend.apiFn.resources.lambda);

// ---------------------------------------------------------------- DynamoDB
const plans = new dynamodb.Table(stack, 'SeatingPlans', {
  partitionKey: { name: 'eventId', type: dynamodb.AttributeType.STRING },
  sortKey: { name: 'version', type: dynamodb.AttributeType.STRING },
  billingMode: dynamodb.BillingMode.PAY_PER_REQUEST,
  removalPolicy: RemovalPolicy.DESTROY,
});

// ---------------------------------------------------------- Step Functions
const invoke = (id: string, fn: typeof backend.solveFn, comment: string) =>
  new tasks.LambdaInvoke(stack, id, {
    lambdaFunction: fn.resources.lambda,
    payloadResponseOnly: true,
    comment,
    retryOnServiceExceptions: true,
  });

const validate = invoke('Validate', backend.validateFn, 'Check guest list, tables and rules');
const solve = invoke('Solve', backend.solveFn, 'Greedy by priority + simulated annealing');
const repair = invoke('Repair', backend.repairFn, 'Seat late RSVPs with the fewest moves');
const explain = invoke('Explain', backend.explainFn, 'Score the plan, list violations and reasons');

const save = new tasks.DynamoPutItem(stack, 'Save plan', {
  table: plans,
  comment: 'Store this plan version for the event',
  item: {
    eventId: tasks.DynamoAttributeValue.fromString(sfn.JsonPath.stringAt('$.eventId')),
    version: tasks.DynamoAttributeValue.fromString(sfn.JsonPath.stringAt('$.record.version')),
    mode: tasks.DynamoAttributeValue.fromString(sfn.JsonPath.stringAt('$.record.mode')),
    metrics: tasks.DynamoAttributeValue.fromString(sfn.JsonPath.jsonToString(sfn.JsonPath.objectAt('$.record.metrics'))),
    assignment: tasks.DynamoAttributeValue.fromString(sfn.JsonPath.jsonToString(sfn.JsonPath.objectAt('$.record.assignment'))),
  },
  resultPath: sfn.JsonPath.DISCARD,
});

const done = new sfn.Succeed(stack, 'Plan ready');
const tail = explain.next(save).next(done);
const definition = validate.next(
  new sfn.Choice(stack, 'Mode?')
    .when(sfn.Condition.stringEquals('$.mode', 'repair'), repair.next(tail))
    .otherwise(solve.next(tail)),
);

const stateMachine = new sfn.StateMachine(stack, 'SeatingWorkflow', {
  stateMachineType: sfn.StateMachineType.EXPRESS,
  definitionBody: sfn.DefinitionBody.fromChainable(definition),
  timeout: Duration.minutes(2),
  tracingEnabled: true,
  logs: {
    destination: new logs.LogGroup(stack, 'SeatingWorkflowLogs', {
      retention: logs.RetentionDays.ONE_WEEK,
      removalPolicy: RemovalPolicy.DESTROY,
    }),
    level: sfn.LogLevel.ALL,
    includeExecutionData: false,
  },
});

// -------------------------------------------------------------- HTTP API
const apiLambda = backend.apiFn.resources.lambda;
stateMachine.grantStartSyncExecution(apiLambda);
plans.grantReadData(apiLambda);
backend.apiFn.addEnvironment('STATE_MACHINE_ARN', stateMachine.stateMachineArn);
backend.apiFn.addEnvironment('PLANS_TABLE', plans.tableName);

const httpApi = new HttpApi(stack, 'SeatingHttpApi', {
  apiName: 'shaadi-seating-api',
  corsPreflight: {
    allowOrigins: ['*'],
    allowMethods: [CorsHttpMethod.GET, CorsHttpMethod.POST, CorsHttpMethod.OPTIONS],
    allowHeaders: ['content-type'],
    maxAge: Duration.hours(1),
  },
});
const integration = new HttpLambdaIntegration('ApiIntegration', apiLambda);
httpApi.addRoutes({ path: '/solve', methods: [HttpMethod.POST], integration });
httpApi.addRoutes({ path: '/plans/{eventId}', methods: [HttpMethod.GET], integration });

backend.addOutput({
  custom: {
    apiUrl: httpApi.apiEndpoint,
    stateMachineArn: stateMachine.stateMachineArn,
    plansTable: plans.tableName,
    region: stack.region,
  },
});
