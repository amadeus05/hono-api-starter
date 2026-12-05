import type { Context } from 'hono';
import { BaseController } from '../../../core/BaseController';
import type { AppEnv } from '../../../env';
import { FieldService } from '../../Services/FieldService';
import type { FieldUpdateDto, FieldWriteDto } from '../Requests/FieldRequests';

export class FieldController extends BaseController {
    private service(c: Context<AppEnv>) {
        return new FieldService(this.container(c).db, this.userId(c));
    }

    index = async (c: Context<AppEnv>) => c.json({ data: await this.service(c).list() });
    store = async (c: Context<AppEnv>) =>
        c.json(await this.service(c).create(this.validated<FieldWriteDto>(c)), 201);
    update = async (c: Context<AppEnv>) =>
        c.json(
            await this.service(c).updateDefinition(this.id(c), this.validated<FieldUpdateDto>(c)),
        );

    delete = async (c: Context<AppEnv>) => {
        await this.service(c).delete(this.id(c));
        return c.body(null, 204);
    };
}
