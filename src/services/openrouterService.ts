import { ChatOpenAI } from '@langchain/openai';
import { config } from '../config.ts';
import { SystemMessage, HumanMessage } from '@langchain/core/messages';
import type { z } from 'zod/v3';
import { createAgent, providerStrategy } from 'langchain';
import { type QueryAnalysisData } from '../prompts/v1/queryAnalyzer.ts';

export type LLMResponse = {
  model: string;
  content: string;
};
function isRetriableModelError(error:unknown): boolean {
  const msg = error instanceof Error ?  error.message : String(error)
  return /429|rate limit|MODEL_RATE_LIMIT|Service Unavailable/i.test(msg)
}

function createClient(model: string) {
  return new ChatOpenAI({
    apiKey: config.apiKey,
    modelName: model,
    temperature: config.temperature,
    configuration: {
      baseURL: 'https://openrouter.ai/api/v1',
      defaultHeaders: {
        'HTTP-Referer': config.httpReferer,
        'X-Title': config.xTitle,
      },
    },
  });
}
export class OpenRouterService {
  private llmClient: ChatOpenAI;

  constructor() {
    this.llmClient = new ChatOpenAI({
      apiKey: config.apiKey,
      modelName: config.models[0],
      temperature: config.temperature,
      configuration: {
        baseURL: 'https://openrouter.ai/api/v1',
        defaultHeaders: {
          'HTTP-Referer': config.httpReferer,
          'X-Title': config.xTitle,
        },
      },

      // Pass provider routing and models array to OpenRouter
      modelKwargs: {
        models: config.models,
        provider: config.provider,
      },
    });
  }

  async generateStructured<T>(
    systemPrompt: string,
    userPrompt: string,
    schema: z.ZodSchema<T>,
  ) {
    let lastError: string | undefined;
    for(const model of config.models){
      try {
        const llmClient = createClient(model);
        const agent = createAgent({
          model: llmClient,
          tools: [],
          responseFormat: providerStrategy(schema),
        });

        const messages = [
          new SystemMessage(systemPrompt),
          new HumanMessage(userPrompt),
        ];

        const data = await agent.invoke({ messages });
        console.log(`✅ LLM OK with model: ${model}`);
        return {
          success: true,
          data: data.structuredResponse as T,
        };

      } catch (error) {
        lastError = error instanceof Error ? error.message : String(error);
        console.log(`⚠️ Model ${model} failed with error: ${lastError}`);

        if(!isRetriableModelError(error)){
          return {sucess:false, error: lastError};
        }
      }
    }
    return {success: false,error: lastError ?? `All models failed`}
    
  }
}
