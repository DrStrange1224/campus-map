import { Inject, Injectable } from '@nestjs/common';
import { DatabaseService } from '../../database/database.service';

@Injectable()
export class GeoLookupService {
  constructor(@Inject(DatabaseService) private readonly db: DatabaseService) {}

  async floorExists(floorId: string): Promise<boolean> {
    const result = await this.db.query<{ id: string }>(
      'SELECT id FROM floors WHERE id = $1',
      [floorId],
    );
    return result.rows.length > 0;
  }

  async findBuildingAtPoint(lat: number, lon: number): Promise<string | null> {
    const result = await this.db.query<{ id: string }>(
      `SELECT b.id
       FROM buildings b
       WHERE ST_Contains(
         b.outline,
         ST_SetSRID(ST_MakePoint($1, $2), 4326)
       )
       LIMIT 1`,
      [lon, lat],
    );
    return result.rows[0]?.id ?? null;
  }
}
