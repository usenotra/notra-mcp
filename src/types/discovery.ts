export type ListUsage = { tools: unknown[]; responseBytes: number };

export type DiscoveryReply = {
  prefix: Buffer;
  end: string;
  headers: Headers;
  usage?: ListUsage;
};
