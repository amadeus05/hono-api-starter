export interface AnimationVersion {
    id: number;
    animationId: number;
    number: number;
    name: string;
    note: string;
    size: number;
    current: boolean;
    createdAt: string;
    url: string;
    downloadUrl: string;
}

export interface AnimationVariant {
    id: number;
    ideaId: number;
    variantId: number | null;
    label: string;
    versions: AnimationVersion[];
}

export type AnimationStore = Pick<AnimationVariant, 'label' | 'variantId'>;

export const animationFileAccept = '.html,.htm,text/html';
export const animationFileLimit = 20 * 1024 * 1024;
