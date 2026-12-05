import type { Context } from 'hono';
import { BaseCrudController } from '../../../core/BaseCrudController';
import { BasePolicy, type PolicyUser } from '../../../core/BasePolicy';
import { BaseResource } from '../../../core/BaseResource';
import type { Idea } from '../../../database/schema/ideas';
import type { AppEnv } from '../../../env';
import { IdeaService, type IdeaWithDetails } from '../../Services/IdeaService';
import { FieldValueService } from '../../Services/FieldValueService';
import type { IdeaFieldChanges } from '../Requests/FieldRequests';
import { ScriptService } from '../../Services/ScriptService';
import type {
    CreateScriptDto,
    SaveVersionDto,
    ScriptParams,
    UpdateScriptDto,
    VersionParams,
} from '../Requests/IdeaRequests';

class IdeaPolicy extends BasePolicy<Idea> {
    override index() {
        return true;
    }

    override store() {
        return true;
    }

    override show(user: PolicyUser, idea?: Idea) {
        return user.id === idea?.ownerId;
    }

    override update(user: PolicyUser, idea?: Idea) {
        return this.show(user, idea);
    }

    override delete(user: PolicyUser, idea?: Idea) {
        return this.show(user, idea);
    }
}

class IdeaResource extends BaseResource<IdeaWithDetails> {
    toJSON() {
        const {
            id,
            workingTitle,
            titleVariants,
            premise,
            notes,
            status,
            createdAt,
            updatedAt,
            tags,
            fields,
            matchedScript,
        } = this.raw;
        return {
            id,
            workingTitle,
            titleVariants,
            premise,
            notes,
            status,
            createdAt,
            updatedAt,
            tags,
            fields,
            matchedScript,
        };
    }
}

export class IdeaController extends BaseCrudController<IdeaService> {
    protected readonly resource = IdeaResource;

    getService(c: Context<AppEnv>) {
        return new IdeaService(this.container(c), this.userId(c));
    }

    protected getPolicy() {
        return new IdeaPolicy();
    }

    summary = async (c: Context<AppEnv>) => {
        await this.authorize(c, 'index');
        return c.json({ data: await this.getService(c).summary() });
    };

    updateTags = async (c: Context<AppEnv>) => {
        const service = this.getService(c);
        const idea = await service.findOrFail(this.id(c));
        await this.authorize(c, 'update', idea);
        const { tagIds } = this.validated<{ tagIds: number[] }>(c);
        return c.json(
            this.toResource(await service.setTags(idea.id, tagIds), this.resourceContext(c)),
        );
    };

    updateFields = async (c: Context<AppEnv>) => {
        const service = this.getService(c);
        const idea = await service.findOrFail(this.id(c));
        await this.authorize(c, 'update', idea);
        const changes = this.validated<IdeaFieldChanges>(c);
        await new FieldValueService(this.container(c).db, this.userId(c)).set(idea.id, changes);
        return c.json(this.toResource(await service.show(idea.id), this.resourceContext(c)));
    };

    private async scripts(c: Context<AppEnv>, action: 'show' | 'update') {
        const idea = await this.getService(c).findOrFail(this.id(c));
        await this.authorize(c, action, idea);
        return { ideaId: idea.id, service: this.container(c).resolve(ScriptService) };
    }

    listScripts = async (c: Context<AppEnv>) => {
        const { ideaId, service } = await this.scripts(c, 'show');
        return c.json({ data: await service.list(ideaId) });
    };

    createScript = async (c: Context<AppEnv>) => {
        const { ideaId, service } = await this.scripts(c, 'update');
        return c.json(await service.create(ideaId, this.validated<CreateScriptDto>(c)), 201);
    };

    showScript = async (c: Context<AppEnv>) => {
        const { ideaId, service } = await this.scripts(c, 'show');
        const { variantId } = this.validated<ScriptParams>(c, 'param');
        const script = await service.show(ideaId, variantId, this.userId(c));
        const fields = await this.scriptFields(c).list([variantId]);
        return c.json({ ...script, fields: fields.get(variantId) ?? {} });
    };

    private scriptFields(c: Context<AppEnv>) {
        return new FieldValueService(this.container(c).db, this.userId(c), 'script');
    }

    updateScriptFields = async (c: Context<AppEnv>) => {
        const { ideaId } = await this.scripts(c, 'update');
        const { variantId } = this.validated<ScriptParams>(c, 'param');
        const service = this.scriptFields(c);
        await service.set(variantId, this.validated<IdeaFieldChanges>(c), ideaId);
        return c.json({ data: (await service.list([variantId])).get(variantId) ?? {} });
    };

    updateScriptTags = async (c: Context<AppEnv>) => {
        const { ideaId, service } = await this.scripts(c, 'update');
        const { variantId } = this.validated<ScriptParams>(c, 'param');
        const { tagIds } = this.validated<{ tagIds: number[] }>(c);
        return c.json({ data: await service.setTags(ideaId, variantId, this.userId(c), tagIds) });
    };

    updateScript = async (c: Context<AppEnv>) => {
        const { ideaId, service } = await this.scripts(c, 'update');
        const { variantId } = this.validated<ScriptParams>(c, 'param');
        return c.json(await service.update(ideaId, variantId, this.validated<UpdateScriptDto>(c)));
    };

    renameScript = async (c: Context<AppEnv>) => {
        const { ideaId, service } = await this.scripts(c, 'update');
        const { variantId } = this.validated<ScriptParams>(c, 'param');
        const { label } = this.validated<{ label: string }>(c);
        return c.json(await service.rename(ideaId, variantId, label));
    };

    deleteScript = async (c: Context<AppEnv>) => {
        const { ideaId, service } = await this.scripts(c, 'update');
        const { variantId } = this.validated<ScriptParams>(c, 'param');
        await service.delete(ideaId, variantId);
        return c.body(null, 204);
    };

    listVersions = async (c: Context<AppEnv>) => {
        const { ideaId, service } = await this.scripts(c, 'show');
        const { variantId } = this.validated<ScriptParams>(c, 'param');
        return c.json({ data: await service.listVersions(ideaId, variantId) });
    };

    showVersion = async (c: Context<AppEnv>) => {
        const { ideaId, service } = await this.scripts(c, 'show');
        const { variantId, versionId } = this.validated<VersionParams>(c, 'param');
        return c.json(await service.showVersion(ideaId, variantId, versionId));
    };

    saveVersion = async (c: Context<AppEnv>) => {
        const { ideaId, service } = await this.scripts(c, 'update');
        const { variantId } = this.validated<ScriptParams>(c, 'param');
        return c.json(
            await service.saveVersion(ideaId, variantId, this.validated<SaveVersionDto>(c)),
            201,
        );
    };

    renameVersion = async (c: Context<AppEnv>) => {
        const { ideaId, service } = await this.scripts(c, 'update');
        const { variantId, versionId } = this.validated<VersionParams>(c, 'param');
        const { label } = this.validated<{ label: string }>(c);
        return c.json(await service.renameVersion(ideaId, variantId, versionId, label));
    };

    deleteVersion = async (c: Context<AppEnv>) => {
        const { ideaId, service } = await this.scripts(c, 'update');
        const { variantId, versionId } = this.validated<VersionParams>(c, 'param');
        await service.deleteVersion(ideaId, variantId, versionId);
        return c.body(null, 204);
    };

    restoreVersion = async (c: Context<AppEnv>) => {
        const { ideaId, service } = await this.scripts(c, 'update');
        const { variantId, versionId } = this.validated<VersionParams>(c, 'param');
        const { revision } = this.validated<{ revision: number }>(c);
        return c.json(await service.restore(ideaId, variantId, versionId, revision));
    };
}
