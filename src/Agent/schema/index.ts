import { SchemaType } from "@google/generative-ai";
import mongoose, { Document, Schema, Model } from "mongoose";

export interface InstagramCommentSchema {
  description: string;
  type: SchemaType;
  items: {
    type: SchemaType;
    properties: {
      comment: {
        type: SchemaType;
        description: string;
        nullable: boolean;
      };
      viralRate: {
        type: SchemaType;
        description: string;
        nullable: boolean;
      };
      commentTokenCount: {
        type: SchemaType;
        description: string;
        nullable: boolean;
      };
    };
    required: string[];
  };
}

export const getInstagramCommentSchema = (): InstagramCommentSchema => {
  return {
    description: `Lists comments that are engaging and have the potential to attract more likes and go viral.`,
    type: SchemaType.ARRAY,
    items: {
      type: SchemaType.OBJECT,
      properties: {
        comment: {
          type: SchemaType.STRING,
          description: "A comment between 150 and 250 characters.",
          nullable: false,
        },
        viralRate: {
          type: SchemaType.NUMBER,
          description: "The viral rate, measured on a scale of 0 to 100.",
          nullable: false,
        },
        commentTokenCount: {
          type: SchemaType.NUMBER,
          description: "The total number of tokens in the comment.",
          nullable: false,
        },
      },
      required: ["comment", "viralRate", "commentTokenCount"],
    },
  };
};

export interface TargetAccount {
  username: string;
  bio: string;
  postsCount: number;
  followersCount: number;
  isBusinessAccount: boolean;
  recentPosts: Post[];
  relevanceScore: number;
  engagementRate: number;
  lastActivity: Date;
}

export interface Post {
  caption: string;
  hashtags: string[];
  likes: number;
  timestamp: Date;
}

export interface SearchOptions {
  maxAccounts?: number;
  searchMethods?: ('hashtag' | 'location' | 'suggested')[];
}


export interface SessionConfig {
  type: 'simple' | 'realistic' | 'scheduled' | 'quick';
  duration: number; // в минутах
  target: string;
  actions: {
    likes: boolean;
    comments: boolean;
    stories: boolean;
    reels: boolean;
    feed: boolean;
    explore: boolean;
  };
  probabilities: {
    like: number;
    comment: number;
    story: number;
    reel: number;
    feed_post: number;
  };
  limits: {
    maxActions: number;
    maxPosts: number;
    maxStories: number;
    maxReels: number;
  };
  behavior: {
    humanLike: boolean;
    randomBreaks: boolean;
    extendedViewing: boolean;
    forceProfileVisit: boolean;
  };
  schedule?: {
    minDelay: number; // ms
    maxDelay: number; // ms
    actionDistribution: {
      posts: number;
      stories: number;
      reels: number;
      feed: number;
    };
  };
}

export interface SessionStats {
  sessionId: string;
  type: string;
  startTime: Date;
  endTime: Date;
  duration: number;
  actions: {
    total: number;
    successful: number;
    failed: number;
    byType: {
      likes: number;
      comments: number;
      stories: number;
      reels: number;
      posts: number;
    };
  };
  engagement: {
    postsViewed: number;
    storiesViewed: number;
    reelsViewed: number;
    likesGiven: number;
    commentsGiven: number;
  };
  targets: string[];
}

export interface SessionAction {
  type: 'like' | 'comment' | 'view_post' | 'view_story' | 'view_reel' | 'feed_interaction';
  description: string;
  execute: () => Promise<boolean>;
  priority: number;
  delay?: { min: number; max: number };
}

export interface ActionHistoryRecord {
  action: string;
  contentType: string;
  timestamp: number;
  data?: any;
}

export interface InteractionConfig {
  type: 'view' | 'like' | 'comment' | 'share';
  contentType: 'post' | 'story' | 'reel';
  mode: 'target' | 'feed';
  options?: {
    duration?: { min: number; max: number };
    probability?: number;
    commentText?: string;
    extendedViewing?: boolean;
    forceProfileVisit?: boolean;
  };
}

export interface InteractionResult {
  success: boolean;
  type: string;
  data?: any;
  error?: string;
}

export interface StatsPeriod {
  start: Date;
  end: Date;
}

export interface StatsFilters {
  contentType?: ('post' | 'story' | 'reel')[];
  actionType?: ('view' | 'like' | 'comment' | 'share')[];
  targetUser?: string;
  minEngagement?: number;
  maxEngagement?: number;
}

export interface StatsReport {
  period: StatsPeriod;
  summary: {
    totalActions: number;
    successfulActions: number;
    successRate: number;
    averageActionsPerHour: number;
    totalTimeSpent: number; // в минутах
  };
  byContentType: {
    posts: ContentTypeStats;
    stories: ContentTypeStats;
    reels: ContentTypeStats;
  };
  byActionType: {
    views: ActionTypeStats;
    likes: ActionTypeStats;
    comments: ActionTypeStats;
    shares: ActionTypeStats;
  };
  engagement: {
    overallScore: number;
    byPeriod: {
      hourly: number[];
      daily: number[];
      weekly: number[];
    };
    trends: {
      posts: TrendData;
      stories: TrendData;
      reels: TrendData;
    };
  };
  targets: TargetStats[];
  recommendations: string[];
}

export interface ContentTypeStats {
  total: number;
  successful: number;
  successRate: number;
  averageTime: number;
  engagement: number;
}

export interface ActionTypeStats {
  total: number;
  successful: number;
  successRate: number;
  frequency: number; // действий в час
}

export interface TrendData {
  current: number;
  previous: number;
  change: number; // процент
  trend: 'up' | 'down' | 'stable';
}

export interface TargetStats {
  username: string;
  interactions: number;
  lastInteraction: Date;
  engagementScore: number;
}

export interface UniversalAction {
  id: string;
  type:  | 'view' 
  | 'like' 
  | 'comment' 
  | 'watch_stories' 
  | 'watch_reels' 
  | 'navigate'
  | 'custom'
  | 'batch'
  | 'sequence'
  | 'conditional'
  | 'noop';
  description: string;
  execute: () => Promise<boolean>;
  priority: number; // 1-10, где 10 - наивысший
  retryCount?: number;
  timeout?: number;
  dependencies?: string[]; // ID действий, от которых зависит это действие
  metadata?: Record<string, any>;
}

export interface ExecuteActionsOptions {
  maxActions?: number;
  maxConcurrent?: number;
  minDelay?: number;
  maxDelay?: number;
  stopOnFailure?: boolean;
  shuffle?: boolean;
  retryFailed?: boolean;
  timeout?: number;
  progressCallback?: (progress: ActionProgress) => void;
}

export interface ActionProgress {
  total: number;
  completed: number;
  successful: number;
  failed: number;
  currentAction?: string;
  estimatedTimeRemaining: number; // в секундах
}

export interface ExecuteActionsResult {
  total: number;
  successful: number;
  failed: number;
  duration: number; // в секундах
  actions: {
    id: string;
    type: string;
    success: boolean;
    duration: number;
    error?: string;
    retries: number;
  }[];
  summary: {
    successRate: number;
    averageTimePerAction: number;
    fastestAction: number;
    slowestAction: number;
  };
}

// Define the interface for the Tweet document
interface ITweet extends Document {
  tweetContent: string;
  imageUrl: string;
  timeTweeted: Date;
}

// Define the schema for the Tweet document
const tweetSchema: Schema<ITweet> = new Schema({
  tweetContent: { type: String, required: true },
  imageUrl: { type: String, required: true },
  timeTweeted: { type: Date, default: Date.now },
});

// Create the model for the Tweet document
const Tweet: Model<ITweet> = mongoose.model<ITweet>("Tweet", tweetSchema);

export default Tweet;
