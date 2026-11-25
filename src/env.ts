import type { Container } from './core/container';
import type { PolicyUser } from './core/BasePolicy';

export type AppEnv = {
    Variables: {
        container: Container;
        user: PolicyUser;
        valid_json: unknown;
        valid_form: unknown;
        valid_query: unknown;
        valid_param: unknown;
    };
};
