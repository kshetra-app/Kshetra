import { requireOptionalNativeModule } from 'expo';

export const campaignMediaShare = requireOptionalNativeModule<{
  share(fileUrl: string, mimeType: string, text: string): Promise<void>;
}>('CampaignMediaShare');
