-- Finds "Half-Life" for "halflife" and "StarCraft" for "star craft" by how the name begins.
create index search_names_joined on search_names (replace(normalized, ' ', ''));
