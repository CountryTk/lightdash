import { Ability, type RawRuleOf } from '@casl/ability';
import {
    AnyType,
    ChartAsCode,
    CustomDimensionType,
    DashboardAsCode,
    DimensionType,
    FeatureFlags,
    ForbiddenError,
    OrganizationMemberRole,
    PossibleAbilities,
    PromotionAction,
    SessionUser,
} from '@lightdash/common';
import { analyticsMock } from '../../analytics/LightdashAnalytics.mock';
import { lightdashConfigMock } from '../../config/lightdashConfig.mock';
import { CoderService } from './CoderService';

const PROJECT_UUID = 'project-uuid';
const ORG_UUID = 'org-uuid';
const SPACE_UUID = 'space-uuid';
const OTHER_SPACE_UUID = 'other-space-uuid';

const makeUser = (
    rules: RawRuleOf<Ability<PossibleAbilities>>[],
): SessionUser =>
    ({
        userUuid: 'user-uuid',
        email: 'user@test.com',
        firstName: 'Test',
        lastName: 'User',
        organizationUuid: ORG_UUID,
        role: OrganizationMemberRole.MEMBER,
        ability: new Ability<PossibleAbilities>(rules),
        abilityRules: [],
    }) as unknown as SessionUser;

const chartAsCode = {
    name: 'Chart',
    slug: 'chart',
    spaceSlug: 'space',
    tableName: 'orders',
    metricQuery: {
        exploreName: 'orders',
        dimensions: [],
        metrics: [],
        filters: {},
        sorts: [],
        limit: 500,
        tableCalculations: [],
    },
    tableConfig: { columnOrder: [] },
    chartConfig: { type: 'table', config: {} },
} as unknown as ChartAsCode;

const dashboardAsCode = {
    name: 'Dashboard',
    slug: 'dashboard',
    spaceSlug: 'space',
    tiles: [],
    filters: { dimensions: [], metrics: [], tableCalculations: [] },
    tabs: [],
} as unknown as DashboardAsCode;

const buildService = () =>
    new CoderService({
        lightdashConfig: lightdashConfigMock,
        analytics: analyticsMock,
        projectModel: {
            get: vi.fn(async () => ({
                projectUuid: PROJECT_UUID,
                organizationUuid: ORG_UUID,
            })),
        } as AnyType,
        savedChartModel: {
            find: vi.fn(async () => []),
            get: vi.fn(),
            create: vi.fn(),
        } as AnyType,
        savedSqlModel: {} as AnyType,
        dashboardModel: {
            find: vi.fn(async () => []),
            create: vi.fn(),
            getByIdOrSlug: vi.fn(),
        } as AnyType,
        spaceModel: {} as AnyType,
        schedulerClient: {} as AnyType,
        promoteService: {
            getPromoteCharts: vi.fn(),
            getPromotedDashboard: vi.fn(),
            getChartChanges: vi.fn(async () => ({
                spaces: [],
                dashboards: [],
                charts: [
                    {
                        action: PromotionAction.NO_CHANGES,
                        data: { uuid: 'chart-uuid' },
                    },
                ],
            })),
            upsertCharts: vi.fn(async (user, changes) => changes),
        } as AnyType,
        spacePermissionService: {
            getSpacesAccessContext: vi.fn(async () => ({
                [SPACE_UUID]: {
                    organizationUuid: ORG_UUID,
                    projectUuid: PROJECT_UUID,
                    inheritsFromOrgOrProject: true,
                    access: [],
                },
                [OTHER_SPACE_UUID]: {
                    organizationUuid: ORG_UUID,
                    projectUuid: PROJECT_UUID,
                    inheritsFromOrgOrProject: true,
                    access: [],
                },
            })),
        } as AnyType,
        contentVerificationModel: {} as AnyType,
        featureFlagModel: {
            get: vi.fn(async () => ({
                id: FeatureFlags.StrictContentAsCodePermissions,
                enabled: true,
            })),
        } as AnyType,
    });

describe('CoderService content-as-code space permissions', () => {
    it('does not let ContentAsCode alone create charts in a space', async () => {
        const service = buildService();
        vi.spyOn(service, 'getOrCreateSpace').mockResolvedValue({
            space: { uuid: SPACE_UUID } as AnyType,
            created: false,
        });
        const user = makeUser([{ subject: 'ContentAsCode', action: 'manage' }]);

        await expect(
            service.upsertChart(
                user,
                PROJECT_UUID,
                chartAsCode.slug,
                chartAsCode,
            ),
        ).rejects.toThrow(ForbiddenError);
        expect(service.savedChartModel.create).not.toHaveBeenCalled();
    });

    it('does not let ContentAsCode alone create dashboards in a space', async () => {
        const service = buildService();
        vi.spyOn(service, 'getOrCreateSpace').mockResolvedValue({
            space: { uuid: SPACE_UUID } as AnyType,
            created: false,
        });
        const user = makeUser([{ subject: 'ContentAsCode', action: 'manage' }]);

        await expect(
            service.upsertDashboard(
                user,
                PROJECT_UUID,
                dashboardAsCode.slug,
                dashboardAsCode,
            ),
        ).rejects.toThrow(ForbiddenError);
        expect(service.dashboardModel.create).not.toHaveBeenCalled();
    });

    it('does not let ContentAsCode alone update or move charts across spaces', async () => {
        const service = buildService();
        vi.mocked(service.savedChartModel.find).mockResolvedValue([
            {
                uuid: 'chart-uuid',
                spaceUuid: OTHER_SPACE_UUID,
                metricQuery: {
                    tableCalculations: [],
                    customDimensions: [],
                },
            } as AnyType,
        ]);
        vi.spyOn(service, 'getOrCreateSpace').mockResolvedValue({
            space: { uuid: SPACE_UUID } as AnyType,
            created: false,
        });
        const user = makeUser([{ subject: 'ContentAsCode', action: 'manage' }]);

        await expect(
            service.upsertChart(
                user,
                PROJECT_UUID,
                chartAsCode.slug,
                chartAsCode,
            ),
        ).rejects.toThrow(ForbiddenError);
        expect(service.promoteService.getPromoteCharts).not.toHaveBeenCalled();
    });

    it('checks chart update access before loading existing SQL details', async () => {
        const service = buildService();
        vi.mocked(service.savedChartModel.find).mockResolvedValue([
            {
                uuid: 'chart-uuid',
                spaceUuid: OTHER_SPACE_UUID,
            } as AnyType,
        ]);
        vi.spyOn(service, 'getOrCreateSpace').mockResolvedValue({
            space: { uuid: SPACE_UUID } as AnyType,
            created: false,
        });
        const user = makeUser([{ subject: 'ContentAsCode', action: 'manage' }]);

        await expect(
            service.upsertChart(user, PROJECT_UUID, chartAsCode.slug, {
                ...chartAsCode,
                metricQuery: {
                    ...chartAsCode.metricQuery,
                    customDimensions: [
                        {
                            id: 'sql_dim',
                            name: 'sql_dim',
                            table: 'orders',
                            type: CustomDimensionType.SQL,
                            sql: '${TABLE}.status',
                            dimensionType: DimensionType.STRING,
                        },
                    ],
                },
            }),
        ).rejects.toThrow(ForbiddenError);
        expect(service.savedChartModel.get).not.toHaveBeenCalled();
        expect(service.promoteService.getPromoteCharts).not.toHaveBeenCalled();
    });

    it('does not let chart create attach to a dashboard without dashboard update access', async () => {
        const service = buildService();
        vi.spyOn(service, 'getOrCreateSpace').mockResolvedValue({
            space: { uuid: SPACE_UUID } as AnyType,
            created: false,
        });
        vi.mocked(service.dashboardModel.find).mockResolvedValue([
            {
                uuid: 'dashboard-uuid',
                spaceUuid: OTHER_SPACE_UUID,
            } as AnyType,
        ]);
        const user = makeUser([
            { subject: 'ContentAsCode', action: 'manage' },
            {
                subject: 'SavedChart',
                action: 'create',
                conditions: { projectUuid: PROJECT_UUID },
            },
        ]);

        await expect(
            service.upsertChart(user, PROJECT_UUID, chartAsCode.slug, {
                ...chartAsCode,
                dashboardSlug: 'dashboard',
            }),
        ).rejects.toThrow(ForbiddenError);
        expect(service.savedChartModel.create).not.toHaveBeenCalled();
    });

    it('does not let ContentAsCode alone update dashboards into target spaces', async () => {
        const service = buildService();
        vi.mocked(service.dashboardModel.find).mockResolvedValue([
            { uuid: 'dashboard-uuid' } as AnyType,
        ]);
        vi.mocked(service.dashboardModel.getByIdOrSlug).mockResolvedValue({
            uuid: 'dashboard-uuid',
            name: 'Dashboard',
            filters: { dimensions: [], metrics: [], tableCalculations: [] },
        } as AnyType);
        vi.spyOn(service, 'getOrCreateSpace').mockResolvedValue({
            space: { uuid: SPACE_UUID } as AnyType,
            created: false,
        });
        const user = makeUser([{ subject: 'ContentAsCode', action: 'manage' }]);

        await expect(
            service.upsertDashboard(
                user,
                PROJECT_UUID,
                dashboardAsCode.slug,
                dashboardAsCode,
            ),
        ).rejects.toThrow(ForbiddenError);
        expect(
            service.promoteService.getPromotedDashboard,
        ).not.toHaveBeenCalled();
    });

    it('does not let chart update bypass dashboard access for dashboard-contained charts', async () => {
        const service = buildService();
        vi.mocked(service.savedChartModel.find).mockResolvedValue([
            {
                uuid: 'chart-uuid',
                spaceUuid: null,
                dashboardUuid: 'dashboard-uuid',
                metricQuery: {
                    tableCalculations: [],
                    customDimensions: [],
                },
            } as AnyType,
        ]);
        vi.mocked(service.dashboardModel.getByIdOrSlug).mockResolvedValue({
            uuid: 'dashboard-uuid',
            spaceUuid: OTHER_SPACE_UUID,
        } as AnyType);
        vi.spyOn(service, 'getOrCreateSpace').mockResolvedValue({
            space: { uuid: SPACE_UUID } as AnyType,
            created: false,
        });
        const user = makeUser([
            { subject: 'ContentAsCode', action: 'manage' },
            {
                subject: 'SavedChart',
                action: 'update',
                conditions: { projectUuid: PROJECT_UUID },
            },
        ]);

        await expect(
            service.upsertChart(
                user,
                PROJECT_UUID,
                chartAsCode.slug,
                chartAsCode,
            ),
        ).rejects.toThrow(ForbiddenError);
        expect(service.promoteService.getPromoteCharts).not.toHaveBeenCalled();
    });

    it('allows unchanged SQL-bearing chart items when current chart has full details', async () => {
        const service = buildService();
        const chartWithSql = {
            ...chartAsCode,
            metricQuery: {
                ...chartAsCode.metricQuery,
                customDimensions: [
                    {
                        id: 'sql_dim',
                        name: 'sql_dim',
                        table: 'orders',
                        type: CustomDimensionType.SQL,
                        sql: '${TABLE}.status',
                        dimensionType: DimensionType.STRING,
                    },
                ],
                tableCalculations: [
                    {
                        name: 'sql_calc',
                        displayName: 'SQL calc',
                        sql: '${orders.count} + 1',
                    },
                ],
            },
        } as ChartAsCode;
        vi.mocked(service.savedChartModel.find).mockResolvedValue([
            {
                uuid: 'chart-uuid',
                spaceUuid: SPACE_UUID,
            } as AnyType,
        ]);
        vi.mocked(service.savedChartModel.get).mockResolvedValue({
            uuid: 'chart-uuid',
            spaceUuid: SPACE_UUID,
            metricQuery: chartWithSql.metricQuery,
        } as AnyType);
        vi.mocked(service.promoteService.getPromoteCharts).mockResolvedValue({
            promotedChart: { chart: { uuid: 'chart-uuid' } },
            upstreamChart: { chart: { uuid: 'chart-uuid' } },
        } as AnyType);
        vi.spyOn(service, 'getOrCreateSpace').mockResolvedValue({
            space: { uuid: SPACE_UUID } as AnyType,
            created: false,
        });
        const user = makeUser([
            { subject: 'ContentAsCode', action: 'manage' },
            {
                subject: 'SavedChart',
                action: 'update',
                conditions: { projectUuid: PROJECT_UUID },
            },
        ]);

        await expect(
            service.upsertChart(
                user,
                PROJECT_UUID,
                chartWithSql.slug,
                chartWithSql,
            ),
        ).resolves.toMatchObject({
            charts: [{ action: PromotionAction.NO_CHANGES }],
        });
        expect(service.savedChartModel.get).toHaveBeenCalledWith('chart-uuid');
        expect(service.promoteService.getPromoteCharts).toHaveBeenCalled();
    });

    it('allows chart create to create a placeholder dashboard in the same allowed space', async () => {
        const service = buildService();
        vi.spyOn(service, 'getOrCreateSpace').mockResolvedValue({
            space: { uuid: SPACE_UUID } as AnyType,
            created: false,
        });
        vi.mocked(service.dashboardModel.find).mockResolvedValue([]);
        vi.mocked(service.dashboardModel.create).mockResolvedValue({
            uuid: 'dashboard-uuid',
        } as AnyType);
        vi.mocked(service.savedChartModel.create).mockResolvedValue({
            uuid: 'chart-uuid',
        } as AnyType);
        const user = makeUser([
            { subject: 'ContentAsCode', action: 'manage' },
            {
                subject: 'SavedChart',
                action: 'create',
                conditions: { projectUuid: PROJECT_UUID },
            },
            {
                subject: 'Dashboard',
                action: 'create',
                conditions: { projectUuid: PROJECT_UUID },
            },
        ]);

        await expect(
            service.upsertChart(user, PROJECT_UUID, chartAsCode.slug, {
                ...chartAsCode,
                dashboardSlug: 'new-dashboard',
            }),
        ).resolves.toMatchObject({
            charts: [{ action: 'create' }],
            dashboards: [],
        });
        expect(service.dashboardModel.create).toHaveBeenCalled();
        expect(service.savedChartModel.create).toHaveBeenCalled();
    });
});
